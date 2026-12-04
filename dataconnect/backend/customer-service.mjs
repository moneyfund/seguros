// Server-only ACOS SQL service. Pass an initialized pg Pool and Firebase Admin Auth.
// No browser bundle, credentials or production activation. Every call uses a verified token.
import {randomUUID} from 'node:crypto';
export class OperationError extends Error {
  constructor(code){super(code);this.code=code}
}
const fail=code=>{throw new OperationError(code)};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function normalizeCustomer(input){
  if(!input||typeof input!=='object'||Array.isArray(input))fail('INVALID_CUSTOMER');
  const allowed=new Set(['id','fullName','email','phone','city','customerType']);
  if(Object.keys(input).some(k=>!allowed.has(k)))fail('UNEXPECTED_FIELD');
  const clean=(key,max,required=false)=>{
    const value=input[key];
    if(value==null&&!required)return null;
    if(typeof value!=='string')fail('INVALID_'+key.toUpperCase());
    const s=value.trim();
    if((required&&!s)||s.length>max||/[\x00-\x1f\x7f]/.test(s))fail('INVALID_'+key.toUpperCase());
    return s||null;
  };
  const id=clean('id',36,true);
  if(!UUID.test(id))fail('INVALID_CUSTOMER_ID');
  const fullName=clean('fullName',120,true);
  const email=clean('email',254);
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail('INVALID_EMAIL');
  const customerType=clean('customerType',20)||'PERSON';
  if(!['PERSON','BUSINESS'].includes(customerType))fail('INVALID_CUSTOMER_TYPE');
  return {id:id.toLowerCase(),fullName,email:email?.toLowerCase()??null,phone:clean('phone',40),city:clean('city',100),customerType};
}
export async function verifyActor(auth,token){
  if(typeof token!=='string'||!token||token.length>8192)fail('AUTH_REQUIRED');
  let claims;
  try{claims=await auth.verifyIdToken(token,true)}catch{fail('AUTH_REQUIRED')}
  if(!claims?.uid||claims.email_verified!==true)fail('AUTH_REQUIRED');
  return claims.uid;
}
// Global permissions only in this initial slice. Department grants are deliberately
// excluded until customer ownership/department semantics have been approved.
const memberSql=`
 SELECT m.id, m.company_id
 FROM public.company_member m
 JOIN public.company c ON c.id=m.company_id
 JOIN public.department d ON d.id=m.department_id AND d.company_id=c.id AND d.active
 WHERE c.slug='main' AND c.active AND m.active AND m.user_firebase_uid=$1
`;
const permissionsSql=`
 SELECT DISTINCT rp.permission_key
 FROM public.member_role mr
 JOIN public.company_role r ON r.id=mr.role_id AND r.company_id=$2 AND r.active
 JOIN public.role_permission rp ON rp.role_id=r.id
 WHERE mr.member_id=$1
`;
async function actor(client,uid){
  const m=await client.query(memberSql,[uid]);
  if(m.rows.length!==1)fail('MEMBERSHIP_REQUIRED');
  const member=m.rows[0];
  const p=await client.query(permissionsSql,[member.id,member.company_id]);
  return {uid,memberId:member.id,companyId:member.company_id,permissions:new Set(p.rows.map(x=>x.permission_key))};
}
const safeColumns='id, full_name AS "fullName", email, phone, city, customer_type AS "customerType", owner_id AS "ownerId", created_at AS "createdAt"';
async function tx(pool,work,readOnly=false){
  const client=await pool.connect();
  try{
    await client.query(readOnly?'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY':'BEGIN ISOLATION LEVEL SERIALIZABLE');
    await client.query("SET LOCAL statement_timeout = '8s'");
    const result=await work(client);
    await client.query('COMMIT');
    return result;
  }catch(error){
    try{await client.query('ROLLBACK')}catch{/* no raw database error in public responses */}
    if(error?.code==='40001'||error?.code==='40P01')fail('RETRY_TRANSACTION');
    throw error;
  }finally{client.release()}
}
export function createCustomerService({pool,auth}){
  return {
    async list(token,{limit=50,after=null}={}){
      if(!Number.isInteger(limit)||limit<1||limit>100||(after!==null&&(typeof after!=='string'||!UUID.test(after))))fail('INVALID_PAGE');
      const uid=await verifyActor(auth,token);
      return tx(pool,async db=>{
        const a=await actor(db,uid);
        const wide=a.permissions.has('customer.read.wide');
        if(!wide&&!a.permissions.has('customer.read.own'))fail('ACCESS_DENIED');
        const result=await db.query(`
          SELECT ${safeColumns} FROM public.customer c
          WHERE c.company_id=$1 AND c.active AND c.archived_at IS NULL
            AND ($2::boolean OR c.owner_id=$3 OR EXISTS (
              SELECT 1 FROM public.customer_assignment ca
              WHERE ca.customer_id=c.id AND ca.member_id=$3 AND ca.active))
            AND ($4::uuid IS NULL OR c.id>$4::uuid)
          ORDER BY c.id LIMIT $5
        `,[a.companyId,wide,a.memberId,after,limit+1]);
        const rows=result.rows.slice(0,limit);
        return {rows,next:result.rows.length>limit?rows.at(-1).id:null};
      },true);
    },
    async create(token,input){
      const data=normalizeCustomer(input);
      const uid=await verifyActor(auth,token);
      return tx(pool,async db=>{
        const a=await actor(db,uid);
        if(!a.permissions.has('customer.create'))fail('ACCESS_DENIED');
        // Client-generated UUID is an idempotency key. It cannot select the owner or tenant.
        const inserted=await db.query(`
          INSERT INTO public.customer
            (id,company_id,owner_id,created_by_firebase_uid,full_name,email,phone,city,customer_type,active,created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true,now())
          ON CONFLICT (id) DO NOTHING RETURNING ${safeColumns}
        `,[data.id,a.companyId,a.memberId,uid,data.fullName,data.email,data.phone,data.city,data.customerType]);
        if(!inserted.rows.length){
          const existing=await db.query(`SELECT ${safeColumns} FROM public.customer
            WHERE id=$1 AND company_id=$2 AND owner_id=$3 AND created_by_firebase_uid=$4 AND active AND archived_at IS NULL`,[data.id,a.companyId,a.memberId,uid]);
          const row=existing.rows[0];
          if(!row||['fullName','email','phone','city','customerType'].some(k=>(row[k]??null)!==(data[k]??null)))fail('IDEMPOTENCY_CONFLICT');
          return {customer:row,created:false};
        }
        await db.query(`INSERT INTO public.operational_audit
          (id,company_id,actor_uid,entity_type,entity_id,action,correlation_id,created_at)
          VALUES ($1,$2,$3,'CUSTOMER',$4,'CREATE',$4,now())`,[randomUUID(),a.companyId,uid,data.id]);
        return {customer:inserted.rows[0],created:true};
      });
    }
  };
}

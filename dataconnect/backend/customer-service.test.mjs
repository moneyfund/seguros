import test from 'node:test';
import assert from 'node:assert/strict';
import {createCustomerService,normalizeCustomer,verifyActor} from './customer-service.mjs';
const id='8f852408-9228-4a72-91a4-659be6d15a23';
const input={id,fullName:' Cliente de prueba ',email:'TEST@example.com',phone:'123',city:'Matagalpa'};
const auth={verifyIdToken:async(t,revoked)=>{assert.equal(revoked,true);return {uid:'u1',email_verified:true}}};
function mock({permissions=['customer.create','customer.read.own'],membership=true,insert=true,existing=null,auditFailure=false}={}){
  const calls=[];let released=false;
  const row={...normalizeCustomer(input),ownerId:'m1'};
  const client={query:async(sql,params=[])=>{
    calls.push({sql,params});
    if(sql.includes('FROM public.company_member'))return {rows:membership?[{id:'m1',company_id:'c1'}]:[]};
    if(sql.includes('FROM public.member_role'))return {rows:permissions.map(permission_key=>({permission_key}))};
    if(sql.includes('INSERT INTO public.customer'))return {rows:insert?[row]:[]};
    if(sql.includes('INSERT INTO public.operational_audit')&&auditFailure)throw Error('audit unavailable');
    if(sql.includes('SELECT')&&sql.includes('FROM public.customer'))return {rows:existing?[existing]:[]};
    return {rows:[]};
  },release:()=>{released=true}};
  return {service:createCustomerService({pool:{connect:async()=>client},auth}),calls,released:()=>released,row};
}
test('rejects injected company, role and actor; normalizes fields',()=>{
  for(const key of ['companyId','ownerId','actorUid','role'])assert.throws(()=>normalizeCustomer({...input,[key]:'evil'}),/UNEXPECTED_FIELD/);
  assert.equal(normalizeCustomer(input).fullName,'Cliente de prueba');
  assert.equal(normalizeCustomer(input).email,'test@example.com');
  assert.throws(()=>normalizeCustomer({...input,id:'invalid'}),/INVALID_CUSTOMER_ID/);
});
test('requires verified non-revoked token',async()=>{
  await assert.rejects(verifyActor({verifyIdToken:async()=>({uid:'u',email_verified:false})},'token'),/AUTH_REQUIRED/);
  await assert.rejects(verifyActor({verifyIdToken:async()=>{throw Error()}},'token'),/AUTH_REQUIRED/);
});
test('no membership or no grant blocks creation before writes',async()=>{
  for(const opts of [{membership:false},{permissions:[]}]){
    const m=mock(opts);await assert.rejects(m.service.create('token',input),/MEMBERSHIP_REQUIRED|ACCESS_DENIED/);
    assert.ok(!m.calls.some(x=>x.sql.includes('INSERT INTO')));assert.ok(m.released());
  }
});
test('create derives owner from verified membership and audits before commit',async()=>{
  const m=mock();assert.equal((await m.service.create('token',input)).created,true);
  const insert=m.calls.find(x=>x.sql.includes('INSERT INTO public.customer'));
  assert.deepEqual(insert.params.slice(0,4),[id,'c1','m1','u1']);
  assert.ok(m.calls.findIndex(x=>x.sql.includes('INSERT INTO public.operational_audit'))<m.calls.findIndex(x=>x.sql==='COMMIT'));
  assert.ok(m.released());
});
test('audit failure rolls back transaction',async()=>{
  const m=mock({auditFailure:true});await assert.rejects(m.service.create('token',input));
  assert.ok(m.calls.some(x=>x.sql==='ROLLBACK'));assert.ok(!m.calls.some(x=>x.sql==='COMMIT'));assert.ok(m.released());
});
test('same request is idempotent; different payload or unavailable ID conflicts',async()=>{
  const same=mock({insert:false,existing:{...normalizeCustomer(input)}});
  assert.equal((await same.service.create('token',input)).created,false);
  assert.ok(!same.calls.some(x=>x.sql.includes('INSERT INTO public.operational_audit')));
  for(const existing of [null,{...normalizeCustomer(input),fullName:'Otro'}]){
    const m=mock({insert:false,existing});await assert.rejects(m.service.create('token',input),/IDEMPOTENCY_CONFLICT/);
  }
});
test('list requires grant and scopes by tenant, owner/assignment and archive',async()=>{
  const m=mock();await m.service.list('token',{limit:20});
  const q=m.calls.find(x=>x.sql.includes('FROM public.customer c'));
  assert.deepEqual(q.params,['c1',false,'m1',null,21]);
  assert.ok(q.sql.includes('c.archived_at IS NULL')&&q.sql.includes('ca.active'));
  const wide=mock({permissions:['customer.read.wide']});await wide.service.list('token');
  assert.equal(wide.calls.find(x=>x.sql.includes('FROM public.customer c')).params[1],true);
  await assert.rejects(mock({permissions:[]}).service.list('token'),/ACCESS_DENIED/);
});

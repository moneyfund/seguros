// Run only in authenticated Google Cloud Shell. No npm install required.
import {execFileSync} from 'node:child_process';
const project='seguros-d1a86';
const endpoint='https://firebasedataconnect.googleapis.com/v1/projects/'+project+'/locations/us-central1/services/acos-enterprise:executeGraphqlRead';
const query=`query OperationalReadiness {
  companies(where: {slug: {eq: "main"}}, limit: 1) { slug active }
  appUsers(limit: 1) { firebaseUid }
  companyMembers(limit: 1) { id }
  departments(limit: 1) { id }
  accessPermissions(limit: 1) { key }
  issuanceRequests(limit: 1) { id }
  commissionPayments(limit: 1) { id }
}`;
try {
  const token=execFileSync('gcloud',['auth','print-access-token','--quiet'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
  if(!token)throw new Error('GOOGLE_AUTH_REQUIRED');
  const res=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({query,operationName:'OperationalReadiness'}),signal:AbortSignal.timeout(45000)});
  const result=await res.json();
  if(!res.ok||result.errors?.length||!result.data)throw new Error('SQL_QUERY_FAILED_HTTP_'+res.status);
  const fields=['companies','appUsers','companyMembers','departments','accessPermissions','issuanceRequests','commissionPayments'];
  if(fields.some(k=>!Array.isArray(result.data[k])))throw new Error('SQL_RESPONSE_INVALID');
  // Output presence only: never print UIDs, names, documents or credentials.
  console.log(JSON.stringify({project,service:'acos-enterprise',read:'OK',mainCompanyPresent:result.data.companies.some(x=>x.slug==='main'&&x.active===true),tables:Object.fromEntries(fields.map(k=>[k,result.data[k].length?'HAS_ROWS':'EMPTY']))},null,2));
}catch(e){console.error('ACOS readiness check failed:',e.message);process.exitCode=1}

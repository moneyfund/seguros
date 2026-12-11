import test from 'node:test';
import assert from 'node:assert/strict';
import {probe} from '../tools/vercel-wif-probe.mjs';
const env={VERCEL_ENV:'production',ACOS_SQL_BUILD_PROBE:'true',ACOS_SQL_GATEWAY_ENABLED:'false',ACOS_SQL_WIF_PROVIDER:'//iam.googleapis.com/projects/373683427082/locations/global/workloadIdentityPools/acos-vercel/providers/vercel-production',VERCEL_OIDC_TOKEN:'fake-vercel-token'};
test('skips by default and in preview; fails closed if gateway activated',async()=>{
  let count=0;const fetcher=async()=>{count++;throw Error('network');};
  assert.equal(await probe({env:{},fetcher}),'skipped');
  assert.equal(await probe({env:{...env,VERCEL_ENV:'preview'},fetcher}),'skipped');
  await assert.rejects(probe({env:{...env,ACOS_SQL_GATEWAY_ENABLED:'true'},fetcher}),/CONFIG_INVALID/);
  assert.equal(count,0);
});
test('exchanges and authenticates only fixed health; logs no tokens',async()=>{
  const calls=[],logs=[];
  const fetcher=async(url,init)=>{
    calls.push({url,init});
    return Response.json([{access_token:'mock-sts'},{token:'mock-iam'},{status:'ok',mode:'read-only'}][calls.length-1]);
  };
  assert.equal(await probe({env,fetcher,log:x=>logs.push(x)}),'ok');
  assert.equal(calls.length,3);
  assert.equal(calls[2].url,'https://acos-sql-api-i5gzx2ulxa-uc.a.run.app/health');
  assert.equal(calls[2].init.headers.Authorization,'Bearer mock-iam');
  assert.equal(calls[2].init.method,'GET');
  assert.equal(calls[0].init.redirect,'error');
  assert(!logs.join(' ').includes('mock-')&&!logs.join(' ').includes('fake-'));
});
test('sanitizes upstream body and stops after failure',async()=>{
  let count=0;
  await assert.rejects(probe({env,fetcher:async()=>{count++;return new Response('secret body',{status:403});}}),/ACOS_WIF_STS_HTTP_403/);
  assert.equal(count,1);
});

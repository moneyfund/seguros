// Build-only test. Never exposes a route, a credential, or customer data.
import { pathToFileURL } from 'node:url';
const audience = '//iam.googleapis.com/projects/373683427082/locations/global/workloadIdentityPools/acos-vercel/providers/vercel-production';
const target = 'https://acos-sql-api-i5gzx2ulxa-uc.a.run.app';
const service = 'acos-vercel-invoker@seguros-d1a86.iam.gserviceaccount.com';
export async function probe({ env = process.env, fetcher = fetch, log = console.log } = {}) {
  if (env.VERCEL_ENV !== 'production' || env.ACOS_SQL_BUILD_PROBE !== 'true') return 'skipped';
  if (env.ACOS_SQL_GATEWAY_ENABLED !== 'false' || env.ACOS_SQL_WIF_PROVIDER !== audience || !env.VERCEL_OIDC_TOKEN) throw new Error('ACOS_WIF_CONFIG_INVALID');
  async function call(stage, url, init) {
    try {
      const res = await fetcher(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(12000) });
      if (!res.ok) throw new Error('HTTP_' + res.status);
      const data = await res.json();
      return data;
    } catch (error) {
      const msg = /^HTTP_[0-9]{3}$/.test(error?.message) ? error.message : 'REQUEST_FAILED';
      throw new Error('ACOS_WIF_' + stage + '_' + msg);
    }
  }
  const post = (data, headers = {}) => ({method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)});
  const exchange = await call('STS','https://sts.googleapis.com/v1/token',post({
    grantType:'urn:ietf:params:oauth:grant-type:token-exchange',
    audience,scope:'https://www.googleapis.com/auth/cloud-platform',
    requestedTokenType:'urn:ietf:params:oauth:token-type:access_token',
    subjectTokenType:'urn:ietf:params:oauth:token-type:jwt',
    subjectToken:env.VERCEL_OIDC_TOKEN,
  }));
  if (typeof exchange.access_token !== 'string' || !exchange.access_token) throw new Error('ACOS_WIF_STS_INVALID');
  const identity = await call('IAM','https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/'+service+':generateIdToken',post({audience:target,includeEmail:true},{Authorization:'Bearer '+exchange.access_token}));
  if (typeof identity.token !== 'string' || !identity.token) throw new Error('ACOS_WIF_IAM_INVALID');
  const health = await call('RUN',target+'/health',{method:'GET',headers:{Authorization:'Bearer '+identity.token}});
  if (health.status !== 'ok' || health.mode !== 'read-only') throw new Error('ACOS_WIF_HEALTH_INVALID');
  log('ACOS_WIF_PROBE_OK: Cloud Run authenticated; mode=read-only');
  return 'ok';
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  probe().catch(error => { console.error(/^ACOS_WIF_[A-Z0-9_]+$/.test(error?.message) ? error.message : 'ACOS_WIF_FAILED'); process.exitCode = 1; });
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {readCustomerShadow} from '../src/sql/customerShadow.ts';
const session = {uid:'dev',emailVerified:true,getIdToken:async()=> 'example.token.value'};
test('disabled by default without fetching credentials or network', async()=>{
  assert.deepEqual(await readCustomerShadow({currentSession:()=>{throw Error('no session access');}}),{status:'disabled'});
});
test('verified session only and same origin fixed read endpoint', async()=>{
  const denied=await readCustomerShadow({enabled:true,currentSession:()=>null});
  assert.equal(denied.status,'denied');
  const result=await readCustomerShadow({enabled:true,currentSession:()=>session,request:async(url,options)=>{
    assert.equal(url,'/api/acos-sql-customers?limit=50');
    assert.equal(options.method,'GET');
    assert.equal(options.cache,'no-store');
    assert.equal(options.headers.Authorization,'Bearer example.token.value');
    return new Response(JSON.stringify({rows:[],next:null}));
  }});
  assert.deepEqual(result,{status:'ok',rows:[],next:null});
});
test('rejects denied, malformed and stale session responses',async()=>{
  const opts={enabled:true,currentSession:()=>session};
  assert.equal((await readCustomerShadow({...opts,request:async()=>new Response('',{status:403})})).status,'denied');
  assert.equal((await readCustomerShadow({...opts,request:async()=>new Response(JSON.stringify({rows:[{}],next:null}))})).status,'unavailable');
  let current=session;
  assert.equal((await readCustomerShadow({...opts,currentSession:()=>current,request:async()=>{
    current=null;return new Response(JSON.stringify({rows:[],next:null}));
  }})).status,'denied');
});

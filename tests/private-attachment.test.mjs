import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readPrivateAttachment,AttachmentGatewayUnavailable} from '../src/privateAttachment.ts';
const CHUNK=2*1024*1024;
test('reads a small file with the authenticated same-origin relay',async()=>{
 const result=await readPrivateAttachment('old','front.jpg','test-token',()=>true,async (url,init)=>{
  assert.equal(url,'/api/acos-attachment');assert.equal(init.headers.Authorization,'Bearer test-token');
  assert.equal(init.cache,'no-store');assert.equal(init.redirect,'error');
  assert.deepEqual(JSON.parse(init.body),{requestId:'old',name:'front.jpg',offset:0});
  return new Response('photo',{headers:{'Content-Type':'image/jpeg','X-ACOS-File-Size':'5'}});
 });
 assert.equal(await result.text(),'photo');assert.equal(result.type,'image/jpeg');
});
test('assembles a file larger than the per-response hosting limit',async()=>{
 const total=CHUNK*2+100;let calls=0;
 const result=await readPrivateAttachment('old','policy.pdf','token',()=>true,async(_url,init)=>{
  const {offset}=JSON.parse(init.body);assert.equal(offset,calls++*CHUNK);
  return new Response(new Uint8Array(Math.min(CHUNK,total-offset)).fill(1),{headers:{'Content-Type':'application/pdf','X-ACOS-File-Size':String(total)}});
 });
 assert.equal(calls,3);assert.equal(result.size,total);
});
test('never treats permission denial as a gateway outage',async()=>{
 await assert.rejects(readPrivateAttachment('old','front.jpg','token',()=>true,async()=>new Response('{}',{status:403})),e=>e.code==='storage/unauthorized'&&!(e instanceof AttachmentGatewayUnavailable));
});
test('rejects truncated or inconsistent download and changed session',async()=>{
 await assert.rejects(readPrivateAttachment('old','front.jpg','token',()=>true,async()=>new Response('x',{headers:{'X-ACOS-File-Size':'2','Content-Type':'image/jpeg'}})),AttachmentGatewayUnavailable);
 let session=true;
 await assert.rejects(readPrivateAttachment('old','front.jpg','token',()=>session,async()=>{session=false;return new Response('x',{headers:{'X-ACOS-File-Size':'1','Content-Type':'image/jpeg'}})}),e=>e.code==='storage/unauthenticated');
});

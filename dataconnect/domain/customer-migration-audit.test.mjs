import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeInventory, listCollection } from '../tools/customer-migration-audit.mjs';
const prefix='projects/seguros-d1a86/databases/(default)/documents/companies/main/';
const s=stringValue=>({stringValue});
const b=booleanValue=>({booleanValue});
const d=(col,id,fields)=>({name:prefix+col+'/'+id,fields});
test('read-only audit flags missing provenance, profile, owner and broken links without exposing PII',()=>{
 const members=[d('members','uid-private',{active:b(true)})];
 const clients=[d('enterpriseClients','client-secret',{fullName:s('PRIVATE NAME'),email:s('private@example.com'),ownerUid:s('uid-private'),profile:{mapValue:{fields:{documentNumber:s('PRIVATE ID')}}}}),
 d('enterpriseClients','archived',{fullName:s('Other'),ownerUid:s('missing-owner'),archived:b(true),unexpected:s('secret')})];
 const issuance=[d('enterpriseIssuance','i1',{clientId:s('client-secret')}),d('enterpriseIssuance','i2',{clientId:s('archived')}),d('enterpriseIssuance','i3',{clientId:s('missing')})];
 const out=summarizeInventory({members,clients,issuance});
 assert.equal(out.clients.profileOutsideSql,1);
 assert.equal(out.clients.missingExplicitCreator,2);
 assert.equal(out.clients.ownerNotInMembers,1);
 assert.equal(out.clients.unknownFields,1);
 assert.equal(out.issuance.missingClient,1);
 assert.equal(out.issuance.linkedToArchivedClient,1);
 assert.equal(out.migration.readyForCutover,false);
 assert.equal(out.migration.writeEnabled,false);
 assert.doesNotMatch(JSON.stringify(out),/PRIVATE|private@example|client-secret|uid-private|missing-owner/);
});
test('pagination uses GET and restricts membership fields, refuses unexpected IDs',async()=>{
 const urls=[];
 const fetcher=async(url,options)=>{
   urls.push(url); assert.equal(options.method,undefined); assert.equal(url.searchParams.get('mask.fieldPaths'),'active');
   return {ok:true,json:async()=> urls.length===1?{documents:[d('members','a',{})],nextPageToken:'page-2'}:{documents:[d('members','b',{})]}};
 };
 assert.equal((await listCollection({collection:'members',token:'test',fetcher})).length,2);
 assert.equal(urls[1].searchParams.get('pageToken'),'page-2');
 await assert.rejects(listCollection({collection:'members',token:'test',fetcher:async()=>({ok:true,json:async()=>({documents:[d('enterpriseClients','a',{})]})})}),/SOURCE_RESPONSE_INVALID/);
});
test('empty inventory never authorizes cutover',()=>{
 const out=summarizeInventory({members:[],clients:[],issuance:[]});
 assert.equal(out.clients.total,0);
 assert.equal(out.migration.readyForCutover,false);
});

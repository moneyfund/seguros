import test from 'node:test';
import assert from 'node:assert/strict';
import {planMember,departments,permissionKeys} from './identity-plan.mjs';
const input={authUser:{uid:'u1',disabled:false,emailVerified:true},legacyMember:{id:'u1',active:true,role:'direccion'},departmentCode:'DIR'};
test('catalogues have no duplicate keys',()=>{assert.equal(new Set(departments.map(x=>x.code)).size,departments.length);assert.equal(new Set(permissionKeys).size,permissionKeys.length)});
test('legacy direction role cannot automatically grant SQL privileges',()=>assert.deepEqual(planMember(input),{firebaseUid:'u1',departmentCode:'DIR',active:false,roleGrants:[],requiresApproval:true}));
test('rejects disabled or unverified Auth users',()=>{for(const change of [{disabled:true},{emailVerified:false}])assert.throws(()=>planMember({...input,authUser:{...input.authUser,...change}}),/AUTH_NOT_ELIGIBLE/)});
test('rejects wrong UID and inactive legacy membership',()=>{for(const change of [{id:'u2'},{active:false}])assert.throws(()=>planMember({...input,legacyMember:{...input.legacyMember,...change}}),/MEMBER_NOT_ELIGIBLE/)});
test('rejects unknown department',()=>assert.throws(()=>planMember({...input,departmentCode:'UNKNOWN'}),/DEPARTMENT_NOT_CONFIRMED/));

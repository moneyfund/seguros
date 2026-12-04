import test from 'node:test';
import assert from 'node:assert/strict';
import {hasPermission,assertSameCompany,assertOwnOrGranted,minorUnits,commissionAmount,paymentBalance,assertPolicyDates} from './invariants.mjs';
const member={id:'m1',companyId:'c1',active:true};
const departmentGrant={active:true,memberId:'m1',companyId:'c1',scope:'DEPARTMENT',departmentId:'emission',permissions:['policy.read.wide']};
const ownGrant={...departmentGrant,scope:'COMPANY',permissions:['policy.read.own']};
test('department grant does not leak into another department or company',()=>{
  const args={member,companyId:'c1',departmentId:'emission',permission:'policy.read.wide',grants:[departmentGrant]};
  assert.equal(hasPermission(args),true);
  assert.equal(hasPermission({...args,departmentId:'finance'}),false);
  assert.equal(hasPermission({...args,companyId:'c2'}),false);
  assert.equal(hasPermission({...args,member:{...member,active:false}}),false);
  assert.equal(hasPermission({...args,member:{...member,id:'m2'}}),false);
});
test('ownership alone is insufficient; assigned department cannot be faked by caller',()=>{
  const input={member,record:{companyId:'c1',ownerMemberId:'m1'},permission:'policy.read',grants:[]};
  assert.throws(()=>assertOwnOrGranted(input),/ACCESS_DENIED/);
  assert.doesNotThrow(()=>assertOwnOrGranted({...input,grants:[ownGrant]}));
  assert.throws(()=>assertOwnOrGranted({...input,record:{...input.record,archivedAt:'now'},grants:[ownGrant]}),/RECORD_ARCHIVED/);
  assert.throws(()=>assertSameCompany('c1',{companyId:'c2'}),/COMPANY_SCOPE_MISMATCH/);
  assert.throws(()=>assertOwnOrGranted({...input,record:{...input.record,departmentId:'finance'},departmentId:'emission',grants:[departmentGrant]}),/ACCESS_DENIED/);
  assert.doesNotThrow(()=>assertOwnOrGranted({...input,record:{...input.record,departmentId:'emission'},grants:[departmentGrant]}));
});
test('exact integer finance and rounding',()=>{
  assert.equal(commissionAmount('10005',1000),1001n);
  assert.equal(commissionAmount(100,0),0n);
  for(const x of [1.5,-1,'1.5',NaN,Number.MAX_SAFE_INTEGER+1,'9223372036854775808']) assert.throws(()=>minorUnits(x));
  assert.throws(()=>commissionAmount(100,10001),/INVALID_COMMISSION_RATE/);
});
test('partial, complete, duplicate, invalid currency and overpayment',()=>{
  const input={amountCents:'1000',currency:'USD',payments:[{amountCents:'400',currency:'USD',idempotencyKey:'a'}]};
  assert.deepEqual(paymentBalance(input),{paid:400n,remaining:600n,status:'PARTIAL'});
  assert.equal(paymentBalance({...input,newPayment:{amountCents:'600',currency:'USD',idempotencyKey:'b'}}).status,'PAID');
  assert.throws(()=>paymentBalance({...input,newPayment:{amountCents:'1',currency:'NIO',idempotencyKey:'b'}}),/CURRENCY_MISMATCH/);
  assert.throws(()=>paymentBalance({...input,newPayment:{amountCents:'1',currency:'USD',idempotencyKey:'a'}}),/DUPLICATE_PAYMENT/);
  assert.throws(()=>paymentBalance({...input,newPayment:{amountCents:'601',currency:'USD',idempotencyKey:'b'}}),/OVERPAYMENT/);
});
test('calendar validity and policy ordering',()=>{
  assert.doesNotThrow(()=>assertPolicyDates('2028-02-29','2029-02-28'));
  assert.throws(()=>assertPolicyDates('2027-02-29','2028-02-28'),/INVALID_POLICY_DATES/);
  assert.throws(()=>assertPolicyDates('2028-02-29','2028-02-29'),/INVALID_POLICY_DATES/);
});

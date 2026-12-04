// Pure business invariants; call inside trusted transactions after verifying identity.
// Not a server endpoint or an authorization boundary.
const deny = code => { throw new Error(code); };
export function hasPermission({member, companyId, departmentId, permission, grants = []}) {
  if (!member?.active || !member.id || !companyId || member.companyId !== companyId || !permission) return false;
  return grants.some(g => g.active === true && g.memberId === member.id &&
    g.companyId === companyId && g.permissions?.includes(permission) &&
    (g.scope === 'COMPANY' || (g.scope === 'DEPARTMENT' && !!departmentId && g.departmentId === departmentId)));
}
export function assertSameCompany(companyId, ...records) {
  if (!companyId || records.some(r => !r || r.companyId !== companyId)) deny('COMPANY_SCOPE_MISMATCH');
}
export function assertOwnOrGranted({member, record, permission, grants}) {
  assertSameCompany(member?.companyId, member, record);
  if (!member.active) deny('MEMBERSHIP_INACTIVE');
  if (record.archivedAt) deny('RECORD_ARCHIVED');
  const departmentId=record.departmentId;
  // Ownership alone never grants a permission.
  if (record.ownerMemberId === member.id && hasPermission({member,companyId:record.companyId,departmentId,permission:permission+'.own',grants})) return;
  if (!hasPermission({member,companyId:record.companyId,departmentId,permission:permission+'.wide',grants})) deny('ACCESS_DENIED');
}
const validCurrencies = new Set(['USD','NIO']);
export function minorUnits(value) {
  // Accept a bigint, safe integer or canonical decimal integer string only.
  if (typeof value === 'number' && !Number.isSafeInteger(value)) deny('INVALID_MINOR_UNITS');
  if (!['number','bigint','string'].includes(typeof value) || !/^(0|[1-9][0-9]*)$/.test(String(value))) deny('INVALID_MINOR_UNITS');
  const result=BigInt(value);
  if (result > 9223372036854775807n) deny('INVALID_MINOR_UNITS');
  return result;
}
export function commissionAmount(baseCents, rateBasisPoints) {
  if (!Number.isInteger(rateBasisPoints) || rateBasisPoints<0 || rateBasisPoints>10000) deny('INVALID_COMMISSION_RATE');
  return (minorUnits(baseCents)*BigInt(rateBasisPoints)+5000n)/10000n;
}
export function paymentBalance({amountCents,currency,payments=[],newPayment}) {
  if (!validCurrencies.has(currency)) deny('INVALID_CURRENCY');
  const total=minorUnits(amountCents);
  const seen=new Set();
  let paid=0n;
  for (const payment of [...payments,...(newPayment?[newPayment]:[])]) {
    if (payment.currency!==currency) deny('CURRENCY_MISMATCH');
    if (!payment.idempotencyKey || seen.has(payment.idempotencyKey)) deny('DUPLICATE_PAYMENT');
    seen.add(payment.idempotencyKey);
    const amount=minorUnits(payment.amountCents);
    if (amount===0n) deny('EMPTY_PAYMENT');
    paid+=amount;
    if (paid>total) deny('OVERPAYMENT');
  }
  return {paid,remaining:total-paid,status:paid===total?'PAID':paid>0n?'PARTIAL':'PENDING'};
}
export function assertPolicyDates(startDate,endDate) {
  function valid(s) {
    if (typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const date=new Date(s+'T00:00:00.000Z');
    return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===s;
  }
  if (!valid(startDate)||!valid(endDate)||endDate<=startDate) deny('INVALID_POLICY_DATES');
}

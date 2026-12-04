// Provisional catalogue. These definitions do not assign privileges to any user.
export const departments=Object.freeze([
  {code:'DIR',name:'Dirección general'},
  {code:'VEN',name:'Comercial y ventas'},
  {code:'OPE',name:'Operaciones y pólizas'},
  {code:'SAC',name:'Servicio al cliente'},
  {code:'FIN',name:'Finanzas y comisiones'},
  {code:'SUP',name:'Supervisión'}
]);
export const permissionKeys=Object.freeze([
  'customer.read.own','customer.read.wide','customer.create','customer.update.own','customer.update.wide',
  'issuance.read.own','issuance.read.wide','issuance.create','issuance.submit.own','issuance.review.wide','issuance.issue.wide',
  'document.read.own','document.read.wide','document.upload.own','document.verify.wide',
  'policy.read.own','policy.read.wide','policy.renew.wide',
  'commission.read.own','commission.read.wide','commission.cut','commission.payment',
  'staff.manage','permissions.manage','audit.read','trash.archive','trash.restore','mail.read.department','mail.read.company'
]);
const known=new Set(departments.map(x=>x.code));
// Build a reviewable plan from independently verified Auth + Firestore identity.
// No role assignment is inferred from email, job title, display name or legacy roles.
export function planMember({authUser,legacyMember,departmentCode}){
  if(!authUser?.uid||authUser.disabled!==false||authUser.emailVerified!==true)throw new Error('AUTH_NOT_ELIGIBLE');
  if(!legacyMember||legacyMember.id!==authUser.uid||legacyMember.active!==true)throw new Error('MEMBER_NOT_ELIGIBLE');
  if(!known.has(departmentCode))throw new Error('DEPARTMENT_NOT_CONFIRMED');
  return {firebaseUid:authUser.uid,departmentCode,active:false,roleGrants:[],requiresApproval:true};
}

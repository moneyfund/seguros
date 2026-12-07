import { executeQuery, getDataConnect, queryRef } from 'firebase/data-connect';
import { auth, firebaseApp } from '../firebase';

// The deployed operations bind identity to auth.uid on the server.
// This adapter is for shadow/read-only verification, never for access decisions.
const config={service:'acos-enterprise',location:'us-central1',connector:'enterprise'};
type Profile={firebaseUid:string;displayName:string;email:string;phone?:string|null;photoStoragePath?:string|null};
type Membership={id:string;company:{id:string;slug:string;publicName:string};department:{id:string;code:string;name:string};employeeCode:string;active:boolean};
export type SqlIdentitySnapshot={profile:Profile|null;memberships:Membership[];status:'unregistered'|'inactive'|'available'};
export async function readSqlIdentity():Promise<SqlIdentitySnapshot>{
  const user=auth.currentUser;
  if(!user||!user.emailVerified)throw new Error('SQL_AUTH_REQUIRED');
  const uid=user.uid;
  await user.getIdToken(true);
  if(auth.currentUser?.uid!==uid)throw new Error('SQL_SESSION_CHANGED');
  const dc=getDataConnect(firebaseApp,config);
  // Profile and memberships only. Role/view operations are not an authorization boundary.
  const [p,m]=await Promise.all([
    executeQuery(queryRef<{appUser:Profile|null}>(dc,'MyProfile')),
    executeQuery(queryRef<{companyMembers:Membership[]}>(dc,'MyCompanyMemberships'))
  ]);
  if(auth.currentUser?.uid!==uid||!auth.currentUser.emailVerified)throw new Error('SQL_SESSION_CHANGED');
  const profile=p.data.appUser??null;
  if(profile&&profile.firebaseUid!==uid)throw new Error('SQL_IDENTITY_MISMATCH');
  const memberships=m.data.companyMembers.filter(x=>x.company.slug==='main');
  if(!profile&&memberships.length)throw new Error('SQL_IDENTITY_INCONSISTENT');
  return {profile,memberships,status:!profile||!memberships.length?'unregistered':memberships.some(x=>x.active)?'available':'inactive'};
}

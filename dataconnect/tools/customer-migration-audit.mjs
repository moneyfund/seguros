// Read-only source inventory; never print document IDs, UIDs, contact details or tokens.
// Run in an authenticated Google Cloud Shell. No dependencies and no write operations.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const PROJECT = 'seguros-d1a86';
const ROOT = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/companies/main';
const MAX_ROWS = 5000;
const string = (v) => typeof v?.stringValue === 'string' ? v.stringValue.trim() : '';
const flag = (v) => v?.booleanValue === true;
const fields = (doc) => doc.fields ?? {};
const docId = (doc) => doc.name.split('/').at(-1);
const filled = (v) => v != null && !('nullValue' in v) && (!('stringValue' in v) || !!string(v));
const snapshot = (rows) => new Map(rows.map(d => [docId(d), fields(d)]));
const supported = new Set(['fullName','email','phone','city','profile','ownerUid','archived','trial','createdAt','createdByUid','customerType']);

export function summarizeInventory({ members, clients, issuance }) {
  const memberMap = snapshot(members), clientMap = snapshot(clients);
  if (memberMap.size !== members.length || clientMap.size !== clients.length) throw new Error('DUPLICATE_SOURCE_ID');
  const report = {
    members: { total: members.length, active: 0, inactiveOrUnknown: 0, authVerificationPending: members.length },
    clients: { total: clients.length, active: 0, archived: 0, missingOwner: 0, ownerNotInMembers: 0, inactiveOwner: 0,
      missingExplicitCreator: 0, creatorNotInMembers: 0, missingCreatedAt: 0, missingCustomerType: 0, invalidCustomerType: 0,
      invalidCoreFields: 0, profileOutsideSql: 0, unknownFields: 0 },
    issuance: { total: issuance.length, linked: 0, missingClient: 0, linkedToArchivedClient: 0 },
    profileFieldPresence: {},
    migration: { writeEnabled: false, readyForCutover: false, requiresApprovedIdentityMapping: true, requiresLegacyIdMapping: true }
  };
  for (const m of memberMap.values()) flag(m.active) ? report.members.active++ : report.members.inactiveOrUnknown++;
  for (const c of clientMap.values()) {
    const out = report.clients;
    flag(c.archived) ? out.archived++ : out.active++;
    const owner = string(c.ownerUid), creator = string(c.createdByUid);
    if (!owner) out.missingOwner++;
    else if (!memberMap.has(owner)) out.ownerNotInMembers++;
    else if (!flag(memberMap.get(owner).active)) out.inactiveOwner++;
    if (!creator) out.missingExplicitCreator++;
    else if (!memberMap.has(creator)) out.creatorNotInMembers++;
    if (!c.createdAt?.timestampValue || !Number.isFinite(Date.parse(c.createdAt.timestampValue))) out.missingCreatedAt++;
    const type = string(c.customerType);
    if (!type) out.missingCustomerType++;
    else if (!['PERSON','BUSINESS'].includes(type)) out.invalidCustomerType++;
    const name = string(c.fullName), email = string(c.email), phone = string(c.phone), city = string(c.city);
    const isInvalid = (v,max) => typeof v?.stringValue !== 'string' && filled(v) || string(v).length > max || /[\x00-\x1f\x7f]/.test(string(v));
    if (!name || isInvalid(c.fullName,120) || isInvalid(c.email,254) || isInvalid(c.phone,40) || isInvalid(c.city,100) ||
        (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) out.invalidCoreFields++;
    // Only fixed field names are ever returned; unknown keys and values are not logged.
    const profile = c.profile?.mapValue?.fields || {};
    if (filled(c.profile) && !c.profile?.mapValue || Object.values(profile).some(filled)) out.profileOutsideSql++;
    for (const key of ['documentType','documentNumber','birthDate','nationality','occupation','department','address','alternatePhone'])
      if (filled(profile[key])) report.profileFieldPresence[key] = (report.profileFieldPresence[key] || 0) + 1;
    if (Object.keys(c).some(k => !supported.has(k))) out.unknownFields++;
  }
  for (const d of issuance) {
    const id = string(fields(d).clientId);
    if (!id || !clientMap.has(id)) report.issuance.missingClient++;
    else {
      report.issuance.linked++;
      if (flag(clientMap.get(id).archived)) report.issuance.linkedToArchivedClient++;
    }
  }
  return report;
}

export async function listCollection({ collection, token, fetcher = fetch }) {
  if (!['members','enterpriseClients','enterpriseIssuance'].includes(collection)) throw new Error('INVALID_COLLECTION');
  const rows = [], seenTokens = new Set(), seenIds = new Set();
  let next;
  do {
    const url = new URL(ROOT + '/' + collection);
    url.searchParams.set('pageSize','200');
    if (next) url.searchParams.set('pageToken',next);
    // Minimize data for memberships and issuance. Customer fields are needed for loss detection.
    const mask = collection === 'members' ? ['active'] : collection === 'enterpriseIssuance' ? ['clientId'] : [];
    for (const field of mask) url.searchParams.append('mask.fieldPaths',field);
    const res = await fetcher(url, { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error('SOURCE_READ_HTTP_' + res.status);
    const body = await res.json();
    if (!body || typeof body !== 'object' || ('documents' in body && !Array.isArray(body.documents)) ||
        (body.nextPageToken != null && typeof body.nextPageToken !== 'string')) throw new Error('SOURCE_RESPONSE_INVALID');
    for (const item of body.documents ?? []) {
      if (typeof item?.name !== 'string' || !item.name.startsWith('projects/' + PROJECT + '/databases/(default)/documents/companies/main/' + collection + '/') ||
          !docId(item) || seenIds.has(item.name)) throw new Error('SOURCE_RESPONSE_INVALID');
      seenIds.add(item.name);
      rows.push(item);
      if (rows.length > MAX_ROWS) throw new Error('SOURCE_LIMIT_EXCEEDED');
    }
    next = body.nextPageToken;
    if (next && seenTokens.has(next)) throw new Error('SOURCE_PAGINATION_LOOP');
    if (next) seenTokens.add(next);
    if (seenTokens.size > 1000) throw new Error('SOURCE_PAGE_LIMIT');
  } while (next);
  return rows;
}

async function main() {
  const token = execFileSync('gcloud',['auth','print-access-token','--quiet'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
  if (!token) throw new Error('GOOGLE_AUTH_REQUIRED');
  const [members,clients,issuance] = await Promise.all(['members','enterpriseClients','enterpriseIssuance'].map(collection => listCollection({collection,token})));
  console.log(JSON.stringify({project:PROJECT, company:'main', snapshot:'non-atomic; repeat with writes paused before cutover', ...summarizeInventory({members,clients,issuance})},null,2));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    const message = typeof error?.message === 'string' && /^(SOURCE_[A-Z_]+(?:\d+)?|GOOGLE_AUTH_REQUIRED|DUPLICATE_SOURCE_ID)$/.test(error.message) ? error.message : 'AUDIT_FAILED';
    console.error(message); process.exitCode = 1;
  });
}

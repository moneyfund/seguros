// Explicit opt-in only. Not connected to any production panel or Firestore fallback.
export interface ShadowSession {
  uid: string;
  emailVerified: boolean;
  getIdToken(forceRefresh: boolean): Promise<string>;
}
export interface SqlCustomer {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  customerType: 'PERSON' | 'BUSINESS';
  ownerId: string;
  createdAt: string;
}
export type ShadowResult =
  | { status: 'disabled' | 'denied' | 'unavailable' }
  | { status: 'ok'; rows: SqlCustomer[]; next: string | null };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isCustomer(value: unknown): value is SqlCustomer {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return typeof v.id === 'string' && uuid.test(v.id)
    && typeof v.ownerId === 'string' && uuid.test(v.ownerId)
    && typeof v.fullName === 'string'
    && [v.email, v.phone, v.city].every(x => x === null || typeof x === 'string')
    && (v.customerType === 'PERSON' || v.customerType === 'BUSINESS')
    && typeof v.createdAt === 'string' && Number.isFinite(Date.parse(v.createdAt));
}
export async function readCustomerShadow(options: {
  enabled?: boolean;
  currentSession: () => ShadowSession | null;
  limit?: number;
  after?: string;
  request?: typeof fetch;
}): Promise<ShadowResult> {
  if (options.enabled !== true) return { status: 'disabled' };
  const session = options.currentSession();
  if (!session?.emailVerified || !session.uid) return { status: 'denied' };
  const limit = options.limit ?? 50;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100 || (options.after !== undefined && !uuid.test(options.after))) return { status: 'unavailable' };
  try {
    const token = await session.getIdToken(true);
    if (options.currentSession() !== session || !session.emailVerified) return { status: 'denied' };
    const params = new URLSearchParams({ limit: String(limit) });
    if (options.after) params.set('after', options.after);
    const response = await (options.request ?? fetch)('/api/acos-sql-customers?' + params, {
      method: 'GET', headers: { Authorization: 'Bearer ' + token },
      credentials: 'omit', cache: 'no-store', redirect: 'error',
      signal: AbortSignal.timeout(28000),
    });
    if (options.currentSession() !== session || !session.emailVerified) return { status: 'denied' };
    if (response.status === 401 || response.status === 403) return { status: 'denied' };
    if (!response.ok) return { status: 'unavailable' };
    const value = await response.json();
    if (options.currentSession() !== session || !session.emailVerified) return { status: 'denied' };
    if (!value || !Array.isArray(value.rows) || value.rows.length > limit || !value.rows.every(isCustomer)
        || (value.next !== null && (typeof value.next !== 'string' || !uuid.test(value.next) || value.rows.at(-1)?.id !== value.next))) return { status: 'unavailable' };
    return { status: 'ok', rows: value.rows, next: value.next };
  } catch {
    return { status: 'unavailable' };
  }
}

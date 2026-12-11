import { createServer } from 'node:http';
import { OperationError } from './customer-service.mjs';

const MAX_BODY = 16384;
const statusFor = code => {
  if (code === 'AUTH_REQUIRED') return 401;
  if (['ACCESS_DENIED', 'MEMBERSHIP_REQUIRED'].includes(code)) return 403;
  if (code === 'IDEMPOTENCY_CONFLICT') return 409;
  if (code === 'RETRY_TRANSACTION') return 503;
  if (code.startsWith('INVALID_') || code === 'UNEXPECTED_FIELD') return 400;
  return 500;
};
function send(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(body));
}
async function readBody(req) {
  if (!/^application\/json(?:\s*;.*)?$/i.test(req.headers['content-type'] || '')) {
    throw new OperationError('INVALID_CONTENT_TYPE');
  }
  const size = req.headers['content-length'];
  if (size && Number(size) > MAX_BODY) throw new OperationError('INVALID_BODY_SIZE');
  let count = 0;
  const chunks = [];
  for await (const chunk of req) {
    count += chunk.length;
    if (count > MAX_BODY) throw new OperationError('INVALID_BODY_SIZE');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new OperationError('INVALID_JSON'); }
}
export function createCustomerHttpServer({ service, mode = 'disabled', allowedOrigins = [], logger = console }) {
  if (!['disabled', 'read-only', 'read-write'].includes(mode)) throw new Error('INVALID_SQL_MODE');
  if (mode !== 'disabled' && !service) throw new Error('SQL_SERVICE_REQUIRED');
  const origins = new Set(allowedOrigins);
  return createServer({ requestTimeout: 15000, headersTimeout: 10000, maxHeaderSize: 16384 }, async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (req.method === 'GET' && (url.pathname === '/health' || url.pathname === '/healthz')) return send(res, 200, { status: 'ok', mode });
      if (url.pathname !== '/v1/customers') return send(res, 404, { error: 'NOT_FOUND' });
      const origin = req.headers.origin;
      if (origin) {
        if (!origins.has(origin)) return send(res, 403, { error: 'ORIGIN_DENIED' });
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
      }
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          'Cache-Control': 'no-store',
        });
        return res.end();
      }
      if (mode === 'disabled') return send(res, 503, { error: 'SQL_DISABLED' });
      if (req.method !== 'GET' && req.method !== 'POST') return send(res, 405, { error: 'METHOD_NOT_ALLOWED' });
      if (req.method === 'POST' && mode !== 'read-write') return send(res, 403, { error: 'SQL_READ_ONLY' });
      const bearer = /^Bearer ([^\s,]+)$/i.exec(req.headers.authorization || '');
      if (!bearer || bearer[1].length > 8192) return send(res, 401, { error: 'AUTH_REQUIRED' });
      if (req.method === 'GET') {
        if ([...url.searchParams.keys()].some(k => !['limit', 'after'].includes(k)) ||
            url.searchParams.getAll('limit').length > 1 || url.searchParams.getAll('after').length > 1) {
          throw new OperationError('INVALID_PAGE');
        }
        const raw = url.searchParams.get('limit');
        if (raw !== null && !/^[1-9][0-9]{0,2}$/.test(raw)) throw new OperationError('INVALID_PAGE');
        return send(res, 200, await service.list(bearer[1], { limit: raw === null ? 50 : Number(raw), after: url.searchParams.get('after') }));
      }
      if (url.search) throw new OperationError('INVALID_QUERY');
      const data = await readBody(req);
      const result = await service.create(bearer[1], data);
      return send(res, result.created ? 201 : 200, result);
    } catch (error) {
      const status = error instanceof OperationError ? statusFor(error.code) : 500;
      if (status === 500) logger.error('SQL_REQUEST_FAILED');
      if (!res.headersSent && !res.destroyed) send(res, status, { error: status === 500 ? 'INTERNAL_ERROR' : error.code });
    }
  });
}

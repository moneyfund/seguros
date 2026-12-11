import { createCustomerService } from './customer-service.mjs';
import { createCustomerHttpServer } from './http-api.mjs';

export function readConfig(env) {
  const mode = env.ACOS_SQL_MODE || 'disabled';
  if (!['disabled', 'read-only', 'read-write'].includes(mode)) throw new Error('INVALID_SQL_MODE');
  const port = Number(env.PORT || 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('INVALID_PORT');
  const allowedOrigins = (env.ACOS_SQL_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean);
  for (const origin of allowedOrigins) {
    const parsed = new URL(origin);
    if (parsed.origin !== origin || parsed.protocol !== 'https:') throw new Error('INVALID_ORIGIN');
  }
  if (mode === 'disabled') return { mode, port, allowedOrigins };
  const required = key => {
    const value = env[key]?.trim();
    if (!value) throw new Error('MISSING_' + key);
    return value;
  };
  const ipType = env.ACOS_SQL_IP_TYPE || 'PRIVATE';
  if (!['PRIVATE', 'PUBLIC', 'PSC'].includes(ipType)) throw new Error('INVALID_SQL_IP_TYPE');
  return {
    mode, port, allowedOrigins, ipType,
    projectId: required('ACOS_FIREBASE_PROJECT'),
    instanceConnectionName: required('ACOS_SQL_INSTANCE'),
    database: required('ACOS_SQL_DATABASE'),
    user: required('ACOS_SQL_IAM_USER'),
  };
}

export async function startRuntime(config) {
  let pool, connector, app, server;
  const close = async () => {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    try { if (pool) await pool.end(); }
    finally {
      try { connector?.close(); }
      finally { if (app) { const { deleteApp } = await import('firebase-admin/app'); await deleteApp(app); } }
    }
  };
  try {
    let service;
    if (config.mode !== 'disabled') {
      const { Connector } = await import('@google-cloud/cloud-sql-connector');
      const { default: pg } = await import('pg');
      const { initializeApp, applicationDefault } = await import('firebase-admin/app');
      const { getAuth } = await import('firebase-admin/auth');
      connector = new Connector();
      const options = await connector.getOptions({
        instanceConnectionName: config.instanceConnectionName, ipType: config.ipType, authType: 'IAM',
      });
      pool = new pg.Pool({
        ...options, user: config.user, database: config.database,
        max: 5, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000,
      });
      pool.on('error', () => console.error('SQL_POOL_ERROR'));
      app = initializeApp({ projectId: config.projectId, credential: applicationDefault() });
      // Fail startup rather than silently serving an unconnected backend.
      await pool.query('SELECT 1');
      service = createCustomerService({ pool, auth: getAuth(app) });
    }
    server = createCustomerHttpServer({ service, mode: config.mode, allowedOrigins: config.allowedOrigins });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(config.port, '0.0.0.0', resolve);
    });
    return { server, close };
  } catch (error) { await close(); throw error; }
}

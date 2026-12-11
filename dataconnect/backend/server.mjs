import { readConfig, startRuntime } from './runtime.mjs';
try {
  const runtime = await startRuntime(readConfig(process.env));
  console.log('SQL_HTTP_STARTED');
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
    const timeout = setTimeout(() => process.exit(1), 10000);
    timeout.unref();
    runtime.close().then(() => process.exit(0), () => process.exit(1));
  });
} catch {
  console.error('SQL_STARTUP_FAILED');
  process.exitCode = 1;
}

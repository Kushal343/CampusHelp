let health;
// Keep previews and incomplete setups closed. Never expose the local demo.
export default async function handle(req, res) {
  const url = new URL(req.url, 'https://localhost');
  const action =
    url.pathname === '/api/campus' ? url.searchParams.get('action') : url.pathname.slice(5);
  res.setHeader('Cache-Control', 'no-store');
  if (!action || !/^[a-z-]+(?:\/\d+)?$/.test(action)) {
    res.statusCode = 404;
    return res.end();
  }
  if (action === 'health' && req.method === 'GET') {
    res.setHeader('Content-Type', 'application/json');
    const ready =
      process.env.VERCEL_ENV === 'production' &&
      process.env.TURSO_DATABASE_URL &&
      process.env.TURSO_AUTH_TOKEN;
    try {
      if (!ready) throw Error('Storage unavailable');
      if (!health || health.until < Date.now()) {
        const { openDatabase } = await import('../src/server/db/database.mjs');
        const { db, get } = openDatabase({ demo: false });
        try {
          get('SELECT 1 FROM users LIMIT 1');
          health = { until: Date.now() + 60000 };
        } finally {
          db.close();
        }
      }
      return res.end(
        JSON.stringify({ storage: 'ok', signInConfigured: !!process.env.GOOGLE_CLIENT_ID }),
      );
    } catch (error) {
      console.error('Storage readiness check failed', error.code==='MODULE_NOT_FOUND'?error.message.split('\n')[0]:error.code || error.name);
      res.statusCode = 503;
      return res.end(JSON.stringify({ storage: 'unavailable' }));
    }
  }
  if (
    process.env.VERCEL_ENV !== 'production' ||
    !process.env.GOOGLE_CLIENT_ID ||
    !process.env.TURSO_AUTH_TOKEN ||
    !process.env.TURSO_DATABASE_URL
  ) {
    res.setHeader('Content-Type', 'application/json');
    if (action === 'state' && req.method === 'GET')
      return res.end(JSON.stringify({ demo: false, me: null, setupPending: true }));
    res.statusCode = 503;
    return res.end(JSON.stringify({ error: 'Student sign-in is being configured.' }));
  }
  req.url = '/api/' + action;
  const { serve } = await import('../src/server/hosted.mjs');
  return serve(req, res);
}

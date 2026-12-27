import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { demo, APP_ORIGIN, GOOGLE_CLIENT_ID } from './config.mjs';
import { handleGoogleRedirect } from './campuses/google-redirect.mjs';
import { fail } from './validation.mjs';
const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.txt': 'text/plain',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
};
export function createHttpServer(api) {
  return createServer(createHandler(api));
}
export function createHandler(api) {
  return async (req, res) => {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; connect-src 'self' https://accounts.google.com/gsi/; frame-src https://accounts.google.com/gsi/; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    );
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Permissions-Policy', 'geolocation=(self)');
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (demo && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.headers.host))
        fail('Local preview only.', 403);
      const path = req.url.split('?')[0];
      if (path === '/healthz' && req.method === 'GET') {
        res.setHeader('Content-Type', 'text/plain');
        return res.end('ok');
      }
      if (path.startsWith('/api/')) {
        if (GOOGLE_CLIENT_ID && path === '/api/google-redirect') {
          if (req.method !== 'POST') fail('Method unavailable.', 405);
          return await handleGoogleRedirect(req, res, api);
        }
        res.setHeader('Content-Type', 'application/json');
        let body = {};
        const photo = /^\/api\/market-photo\/\d+$/.test(path);
        if (req.method === 'POST' && path !== '/api/state' && !photo) {
          const expected = demo ? 'http://' + req.headers.host : APP_ORIGIN;
          if (req.headers.origin !== expected || req.headers['content-type'] !== 'application/json')
            fail('Invalid origin.', 403);
          let raw = '';
          req.setEncoding('utf8');
          for await (const part of req) {
            raw += part;
            if (raw.length > (path === '/api/market' ? 370000 : 8000))
              fail('Request too long.', 413);
          }
          try {
            body = JSON.parse(raw);
          } catch {
            fail('Invalid data.');
          }
          if (!body || typeof body !== 'object') fail('Invalid data.');
        } else if (req.method !== 'GET' || (path !== '/api/state' && !photo))
          fail('Method unavailable.', 405);
        const result = await api(path, body, req, res);
        if (photo) {
          res.setHeader('Content-Type', 'image/jpeg');
          return res.end(result);
        }
        return res.end(JSON.stringify(result));
      }
      const name = path === '/' ? '/index.html' : path;
      const type = types[extname(name)];
      if (
        !type ||
        !/^\/(?:(?:assets|shared|js(?:\/(?:features|core|components))?|css)\/)?[\w-]+\.\w+$/.test(
          name,
        )
      )
        fail('Not found.', 404);
      let data;
      try {
        data = readFileSync(new URL('../../public' + name, import.meta.url));
      } catch {
        fail('Not found.', 404);
      }
      res.setHeader('Content-Type', type);
      if (name.startsWith('/assets/')) res.setHeader('Cache-Control', 'public,max-age=3600');
      res.end(data);
    } catch (err) {
      if (!err.status) console.error(err);
      res.statusCode = err.status || 500;
      res.end(JSON.stringify({ error: err.status ? err.message : 'Please try again.' }));
    }
  };
}

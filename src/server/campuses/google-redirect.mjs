import { APP_ORIGIN } from '../config.mjs';

// The GIS redirect is a form POST. All other API writes stay same-origin JSON.
export async function handleGoogleRedirect(req, res, api) {
  function finish(reason) {
    res.statusCode = 303;
    res.setHeader('Location', reason ? '/?signin=' + reason : '/');
    res.end();
  }
  const { origin, cookie = '' } = req.headers;
  const type = req.headers['content-type']?.split(';')[0].trim().toLowerCase();
  if (
    type !== 'application/x-www-form-urlencoded' ||
    (origin && !['null', 'https://accounts.google.com', APP_ORIGIN].includes(origin))
  )
    return finish('failed');

  let raw = '';
  req.setEncoding('utf8');
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 12000) return finish('failed');
  }
  const form = new URLSearchParams(raw);
  const csrf = cookie.match(/(?:^|;\s*)g_csrf_token=([^;]+)/)?.[1];
  if (
    !csrf ||
    form.getAll('g_csrf_token').length !== 1 ||
    csrf !== form.get('g_csrf_token') ||
    !/(?:^|;\s*)__Host-campusNonce=[a-f0-9]{64}(?:;|$)/.test(cookie)
  )
    return finish('expired');
  const credential = form.get('credential');
  if (!credential || form.getAll('credential').length !== 1) return finish('failed');
  try {
    // Reuse verification of the signed token, audience, nonce and BITS membership.
    await api('/api/google', { credential }, req, res);
  } catch (error) {
    if (error.status === 400 || error.status === 403) return finish('account');
    if (!error.status) console.error('Google sign-in could not create a session.');
    return finish('failed');
  }
  return finish();
}

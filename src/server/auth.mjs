import { randomBytes, randomInt } from 'node:crypto';
import { resolveCampus } from './campuses/resolver.mjs';
import { demo, MAIL_FROM, RESEND_API_KEY, GOOGLE_CLIENT_ID } from './config.mjs';
import { field, fail } from './validation.mjs';
const minute = 60000;
export function createAuth({ get, run }) {
  const codes = new Map();
  const sendTimes = [];

  async function issueCode(input) {
    const email = field(input, 'email', 80).toLowerCase();
    const campusId = resolveCampus(email);
    const now = Date.now();
    for (const [key, x] of codes) if (now - x.time > 10 * minute) codes.delete(key);
    while (sendTimes.length && now - sendTimes[0] > minute) sendTimes.shift();
    if (sendTimes.length >= 30 || (!demo && now - codes.get(email)?.time < minute))
      fail('Please wait a minute and try again.', 429);
    const code = String(randomInt(100000, 1000000));
    sendTimes.push(now);
    codes.set(email, { campusId, code, time: now, attempts: 0 });
    if (demo) return { preview: code };
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: MAIL_FROM,
          to: [email],
          subject: 'CampusHelp sign-in code',
          text:
            'Your CampusHelp code is ' +
            code +
            '. It expires in 10 minutes. Do not share this code.',
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!resp.ok) throw Error();
    } catch {
      codes.delete(email);
      fail('We couldn’t send the email. Please try again later.', 503);
    }
    return {};
  }
  return async function authenticate(path, b, req, res) {
    const now = Date.now();
    const token = req.headers.cookie?.match(/(?:^|;\s*)campus=(\w+)/)?.[1] || '';
    const me = get(
      'SELECT u.id,u.email,u.campusId,u.name,u.avatar,u.place,u.checked,u.hostel FROM users u JOIN sessions s ON u.id=s.user WHERE s.token=? AND s.expires>?',
      token,
      now,
    );
    // This optional consistency check can only deny access. Identity always comes from the cookie.
    const viewer = req.headers['x-campushelp-viewer'];
    if (viewer !== undefined && viewer !== String(me?.id))
      fail('Your account changed in another tab. Please try again.', 409);
    function session(user) {
      const value = user ? randomBytes(32).toString('hex') : '';
      const age = user ? 7 * 86400 : 0;
      run('DELETE FROM sessions WHERE token=? OR expires<=?', token, now);
      if (user) run('INSERT INTO sessions VALUES(?,?,?)', value, user, now + age * 1000);
      res.setHeader(
        'Set-Cookie',
        'campus=' +
          value +
          '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
          age +
          (demo ? '' : '; Secure'),
      );
      return { ok: true };
    }
    if (path === '/api/logout') return { response: session(null) };
    if (path === '/api/demo' && demo && [1, 2, 3].includes(b.id)) {
      run(
        'UPDATE users SET checked=? WHERE id=? AND NOT EXISTS(SELECT 1 FROM fixes WHERE user=?)',
        now,
        b.id,
        b.id,
      );
      return { response: session(b.id) };
    }
    if (GOOGLE_CLIENT_ID && path === '/api/google-challenge') {
      const nonce = randomBytes(32).toString('hex');
      // Only the short-lived redirect challenge must accompany Google's cross-site POST.
      const sameSite = b.redirect === true ? 'None' : 'Strict';
      res.setHeader(
        'Set-Cookie',
        `__Host-campusNonce=${nonce}; HttpOnly; Secure; Path=/; SameSite=${sameSite}; Max-Age=600`,
      );
      return { response: { nonce } };
    }
    if (GOOGLE_CLIENT_ID && path === '/api/google') {
      const nonce = req.headers.cookie?.match(
        /(?:^|;\s*)__Host-campusNonce=([a-f0-9]{64})(?:;|$)/,
      )?.[1];
      const { googleStudent } = await import('./campuses/google.mjs');
      const { email, campusId, subject } = await googleStudent(
        b.credential,
        nonce,
        GOOGLE_CLIENT_ID,
      );
      run(
        'INSERT INTO users(email,campusId,googleSubject) VALUES(?,?,?) ON CONFLICT DO NOTHING',
        email,
        campusId,
        subject,
      );
      run(
        'UPDATE users SET googleSubject=? WHERE email=? AND campusId=? AND googleSubject IS NULL AND NOT EXISTS(SELECT 1 FROM users WHERE googleSubject=?)',
        subject,
        email,
        campusId,
        subject,
      );
      const account = get(
        'SELECT id FROM users WHERE email=? AND campusId=? AND googleSubject=?',
        email,
        campusId,
        subject,
      );
      if (!account) fail('The Google account does not match this profile.', 403);
      const response = session(account.id);
      res.setHeader('Set-Cookie', [
        res.getHeader('Set-Cookie'),
        '__Host-campusNonce=; Secure; HttpOnly; Path=/; SameSite=None; Max-Age=0',
      ]);
      return { response };
    }
    if (!GOOGLE_CLIENT_ID && path === '/api/code') return { response: await issueCode(b.email) };
    if (!GOOGLE_CLIENT_ID && path === '/api/verify') {
      const email = field(b.email, 'email', 80).toLowerCase();
      const entry = codes.get(email);
      if (!entry || now - entry.time > 10 * minute || ++entry.attempts > 5 || entry.code !== b.code)
        fail('Incorrect or expired code. Try again or request a new one.');
      codes.delete(email);
      run(
        'INSERT INTO users(email,campusId) VALUES(?,?) ON CONFLICT(email) DO NOTHING',
        email,
        entry.campusId,
      );
      const account = get(
        'SELECT id FROM users WHERE email=? AND campusId=?',
        email,
        entry.campusId,
      );
      if (!account) fail('Campus verification failed.', 403);
      return { response: session(account.id) };
    }

    return { me, token };
  };
}

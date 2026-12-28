import { IdentityPoolClient, JWT } from 'google-auth-library';
import { getVercelOidcToken } from '@vercel/functions/oidc';
import { fail } from '../validation.mjs';

const scopes = ['https://www.googleapis.com/auth/firebase.messaging'];
export function firebaseSender(
  env = process.env,
  transport = fetch,
  supplier = getVercelOidcToken,
) {
  const { FCM_CLIENT_EMAIL: email, FCM_PRIVATE_KEY: key } = env;
  const hosted = env.VERCEL === '1';
  const project = hosted ? 'campushelp-bits' : env.FCM_PROJECT_ID;
  let client;
  if (hosted) {
    if (env.VERCEL_ENV !== 'production') return null;
    client = new IdentityPoolClient({
      audience:
        '//iam.googleapis.com/projects/336089539269/locations/global/workloadIdentityPools/campushelp-vercel/providers/production',
      subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
      subject_token_supplier: { getSubjectToken: () => supplier() },
      service_account_impersonation_url:
        'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/campushelp-push@campushelp-bits.iam.gserviceaccount.com:generateAccessToken',
      scopes,
    });
  } else {
    if (!/^[a-z][a-z0-9-]{4,29}$/.test(project || '') || !email || !key) return null;
    client = new JWT({ email, key: key.replaceAll('\\n', '\n'), scopes });
  }
  return async (message, validateOnly = false) => {
    const { token } = await client.getAccessToken();
    const response = await transport(
      'https://fcm.googleapis.com/v1/projects/' + project + '/messages:send',
      {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, validate_only: validateOnly }),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (response.ok) return 'sent';
    const error = (await response.json()).error;
    if (error?.details?.some((d) => d.errorCode === 'UNREGISTERED')) return 'gone';
    return 'failed';
  };
}

export function androidPush(db, send = firebaseSender()) {
  const remove = db.prepare('DELETE FROM android_devices WHERE session=? AND registration=?');
  const devices = db.prepare(
    'SELECT d.* FROM android_devices d JOIN sessions s ON d.session=s.token WHERE s.user=? AND s.expires>?',
  );
  async function deliver(device, user, alert, ttl) {
    if (!send || ttl < 1) return false;
    try {
      const status = await send({
        token: device.registration,
        android: { priority: 'HIGH', ttl: ttl + 's' },
        data: {
          user: String(user),
          title: alert.title,
          body: alert.body,
          request: String(alert.request || 0),
          expires: String(Date.now() + ttl * 1000),
        },
      });
      if (status === 'gone') remove.run(device.session, device.registration);
      return status === 'sent';
    } catch {
      console.warn('Android notification delivery failed');
      return false;
    }
  }
  return {
    status(session) {
      return {
        configured: Boolean(send),
        enabled: Boolean(db.prepare('SELECT 1 FROM android_devices WHERE session=?').get(session)),
      };
    },
    async configure(me, b, session) {
      if (me.id !== b.user) fail('Account changed.', 409);
      if (b.disable === true) {
        db.prepare('DELETE FROM android_devices WHERE session=?').run(session);
      } else {
        if (!send) fail('Firebase messaging is not configured on this server.', 503);
        if (b.test === true) {
          const device = devices.all(me.id, Date.now()).find((d) => d.session === session);
          if (
            !device ||
            !(await deliver(
              device,
              me.id,
              { title: 'CampusHelp', body: 'Test notification received.' },
              60,
            ))
          )
            fail('Could not send a test. Enable notifications again.', 503);
        } else {
          if (
            typeof b.registration !== 'string' ||
            !/^[A-Za-z0-9_:\-.]{30,4096}$/.test(b.registration)
          )
            fail('Invalid Firebase registration.');
          db.prepare(
            'INSERT OR REPLACE INTO android_devices(session,registration) SELECT token,? FROM sessions WHERE token=? AND user=? AND expires>?',
          ).run(b.registration, session, me.id, Date.now());
        }
      }
      return { ok: true };
    },
    async notify(user, alert, ttl) {
      if (!send) return;
      await Promise.all(
        devices.all(user, Date.now()).map((device) => deliver(device, user, alert, ttl)),
      );
    },
  };
}

const { PORT = 4242, RESEND_API_KEY, MAIL_FROM, GOOGLE_CLIENT_ID, TEST_DB } = process.env;
const hosted = process.env.VERCEL === '1';
const APP_ORIGIN =
  process.env.APP_ORIGIN ||
  (hosted && process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL
    : '');
const demo =
  !hosted &&
  !GOOGLE_CLIENT_ID &&
  !RESEND_API_KEY &&
  !MAIL_FROM &&
  !APP_ORIGIN &&
  process.env.NODE_ENV !== 'production';
if (!demo) {
  if (!APP_ORIGIN.startsWith('https://') || new URL(APP_ORIGIN).origin !== APP_ORIGIN)
    throw Error('Set APP_ORIGIN to the HTTPS origin without a trailing slash.');
  if (GOOGLE_CLIENT_ID && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(GOOGLE_CLIENT_ID))
    throw Error('Invalid Google web client ID.');
  if (!GOOGLE_CLIENT_ID && (hosted || !RESEND_API_KEY || !MAIL_FROM))
    throw Error('Configure a Google web client ID for live sign-in.');
  if (hosted && (TEST_DB || !process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN))
    throw Error('A persistent Turso database is required on Vercel.');
}
export { PORT, RESEND_API_KEY, MAIL_FROM, GOOGLE_CLIENT_ID, APP_ORIGIN, TEST_DB, demo, hosted };

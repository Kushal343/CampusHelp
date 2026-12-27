import { OAuth2Client } from 'google-auth-library';
import { resolveCampus } from './resolver.mjs';
import { fail } from '../validation.mjs';

const google = new OAuth2Client();

export async function googleStudent(credential, nonce, audience, verifier = google) {
  if (typeof credential !== 'string' || credential.length > 6000 || !nonce || !audience)
    fail('Restart Google sign-in.', 401);
  let claims;
  try {
    const ticket = await verifier.verifyIdToken({ idToken: credential, audience });
    claims = ticket.getPayload();
  } catch {
    fail('Google could not verify this sign-in. Please try again.', 401);
  }
  if (
    !claims?.sub ||
    claims.nonce !== nonce ||
    claims.email_verified !== true ||
    typeof claims.email !== 'string'
  )
    fail('Google could not verify this student account.', 401);
  const email = claims.email.toLowerCase();
  const campusId = resolveCampus(email);
  if (claims.hd !== email.split('@')[1] && claims.hd !== 'bits-pilani.ac.in')
    fail('Choose your BITS Google Workspace account.', 403);
  return { email, campusId, subject: claims.sub };
}

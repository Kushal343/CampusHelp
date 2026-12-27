import { api } from '../api.js';
import { $ } from '../ui.js';

let loading;
function loadGoogle() {
  if (!loading)
    loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.onload = () => resolve(window.google.accounts.id);
      script.onerror = () =>
        reject(new Error('Google sign-in did not load. Check your connection and refresh.'));
      document.head.append(script);
    });
  return loading;
}

export async function googleSignIn(clientId) {
  const container = $('#google-signin');
  const errorText = $('main .error-text');
  const reason = new URLSearchParams(location.search).get('signin');
  if (reason) {
    history.replaceState(null, '', '/');
    errorText.textContent =
      reason === 'account'
        ? 'Choose a BITS student account from Hyderabad, Goa or Pilani.'
        : reason === 'expired'
          ? 'Your sign-in expired. Allow cookies for CampusHelp and try again.'
          : 'Could not complete Google sign-in. Please try again.';
  }
  try {
    const [identity, { nonce }] = await Promise.all([
      loadGoogle(),
      api('google-challenge', { redirect: true }),
    ]);
    if (!container.isConnected) return;
    identity.initialize({
      client_id: clientId,
      nonce,
      ux_mode: 'redirect',
      login_uri: new URL('/api/google-redirect', location.origin).href,
    });
    container.replaceChildren();
    identity.renderButton(container, {
      theme: 'outline',
      size: 'large',
      width: Math.min(container.clientWidth, 400),
    });
  } catch (error) {
    container.replaceChildren();
    errorText.textContent = error.message;
  }
}

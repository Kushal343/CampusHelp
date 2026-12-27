import { campuses } from '../../shared/campuses.js';
import { googleSignIn } from './google-signin.js';
import { api } from '../api.js';
import { $, dialog, icon, avatar, open } from '../ui.js';
import { profileForm, authPage } from './account.js';
import { showProfile, showLeaderboard } from './community.js';
export function accountActions({ state, render, refresh, toast }) {
  let email = '',
    preview = '';
  function reset() {
    email = '';
    preview = '';
  }
  const changeSession = async (button) => {
    const n = Number(button.dataset.value);
    const action = button.dataset.act;
    await api(action, action === 'demo' ? { id: n } : {});
    dialog.close();
    localStorage.setItem('visited', '1');
    await refresh(true);
  };
  const actions = {
    menu: () => {
      $('.menu').hidden = !$('.menu').hidden;
      $('.identity').setAttribute('aria-expanded', String(!$('.menu').hidden));
    },
    myProfile: async () => {
      await showProfile();
    },
    boardProfile: async (button) => {
      const n = Number(button.dataset.value);
      await showProfile({ user: n, period: button.dataset.period });
    },
    leaderboard: async (button) => {
      const me = state().me;
      await showLeaderboard(me, button.dataset.period);
    },
    membership: async (button) => {
      const me = state().me;
      const n = Number(button.dataset.value);
      await api('leaderboard-membership', { listed: n === 1 });
      await showLeaderboard(me, button.dataset.period);
    },
    profile: () => {
      const data = state();
      open('Edit profile', profileForm(data), 'profile');
    },
    switch: () => {
      const me = state().me;
      open(
        'Switch demo student',
        `<p>Try both sides of a request at BITS Hyderabad.</p>
      ${['Aarav Mehta', 'Rohan Sharma', 'Ananya Rao'].map((name, i) => `<button class="demo-person" data-act="demo" data-value="${i + 1}">${avatar({ name, avatar: i })}${name}${i + 1 === me?.id ? icon('check') : ''}</button>`).join('')}`,
        'switch',
      );
    },
    sampleEmail: (button) => {
      const input = $('[name=email]');
      input.value = 'f20240001@' + campuses[button.dataset.value].domain;
      input.focus();
    },
    demo: changeSession,
    logout: changeSession,
    resetEmail: () => {
      reset();
      render();
    },
  };
  const forms = {
    code: async (form, values) => {
      const result = await api('code', values);
      email = values.email.trim();
      preview = result.preview;
      render();
    },
    verify: async (form, values) => {
      await api('verify', { email, ...values });
      email = '';
      await refresh(true);
    },
    profile: async (form, values) => {
      await api('profile', values);
      dialog.close();
      await refresh(true);
      toast('Profile saved.');
    },
  };
  const googleLogin = () => googleSignIn(state().googleClientId);
  return { actions, forms, reset, googleLogin, screen: () => authPage(state(), email, preview) };
}

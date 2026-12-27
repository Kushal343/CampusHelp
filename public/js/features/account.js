import { campuses } from '../../shared/campuses.js';
import { reward } from '../../shared/handoffs.js';
import { esc, icon, avatar, first, $, logo, placeInput, submit } from '../ui.js';
import { renderNavigation, syncToggle } from './navigation.js';
export function renderHeader(data, page) {
  const me = data.me;
  const focusedAction = $('header [data-act]:focus')?.dataset.act;
  const navigation = renderNavigation(Boolean(me?.name), page, campuses[me?.campusId]?.name);
  $('header').innerHTML = `<div class="wrap topbar">${me?.name ? navigation : logo}
    ${
      me?.name
        ? `<div class="account">
      <button data-act="alerts" class="bell" aria-label="Notifications">${icon('bell', 23)}${data.alerts.some((a) => !a.seen) ? '<i></i>' : ''}</button>
      <button class="identity" aria-label="Account menu" aria-controls="account-menu" aria-expanded="false" data-act="menu">${avatar(me)}<span>${first(me.name)}</span>${icon('chevron-down', 16)}</button>
      <div class="menu" id="account-menu" hidden><strong>${esc(me.name)}</strong><small>${data.demo ? 'Local demo · BITS ' + campuses[me.campusId].name : esc(me.email)}</small>
        <div class="karma-line">${icon('graduation-cap', 17)} ${data.reputation.karma} karma · ${data.reputation.verified} verified</div>
        <button data-act="myProfile">${icon('award')}My helper profile</button>
        <button data-act="leaderboard">${icon('trophy')}Campus leaderboard</button>
        <button data-act="profile">${icon('user-round')}Edit profile</button>
        <button data-act="location">${icon('map-pin')}Update location</button>
        ${data.demo ? `<button data-act="switch">${icon('repeat-2')}Switch demo student</button>` : ''}
        ${data.demo && me.avatar !== null ? `<button data-act="logout">${icon('graduation-cap')}Student sign-in</button>` : ''}
        <button data-act="logout">${icon('log-out')}Sign out</button>
      </div>
    </div>`
        : `<span class="campus">${icon('university')} BITS ${me ? campuses[me.campusId].name : 'Pilani'}</span>`
    }</div>`;
  syncToggle();
  if (focusedAction) $('header [data-act="' + focusedAction + '"]')?.focus({ preventScroll: true });
}
export function profileForm(data) {
  const me = data.me;
  return `<form data-form="profile">
    ${me.name ? `<div class="karma-summary"><strong>${data.reputation.karma} karma</strong><small>${data.reputation.verified} verified handoffs · ${reward} points per handoff</small></div>` : ''}<label>Display name<input name="name" required maxlength="40" placeholder="Your name" autocomplete="name" value="${esc(me.name)}"></label>
    ${
      me.name
        ? '<small>Open Update location to choose GPS or a landmark.</small>'
        : `<label>Current location${placeInput('place', me.place)}</label>
    <small>Start with a private 15-minute check-in. Set your availability on the feed to receive nearby requests.</small>`
    }
    <label>Hostel (optional)<input name="hostel" value="${esc(me.hostel)}" maxlength="48" placeholder="Hostel name only"></label>
    <small>Used for hostel polls. Enter the same name as your hostel mates and leave out your room number. Membership is self-reported.</small>
    ${submit(me.name ? 'Save changes' : 'Create profile')}</form>`;
}
export function authPage(data, email, preview) {
  if (data.setupPending)
    return `<section class="auth"><div class="auth-art"></div><div class="auth-inner"><h1>CampusHelp</h1><p>Student sign-in is being configured for BITS Hyderabad, Goa and Pilani. Please check back soon.</p></div></section>`;
  const me = data.me;
  const content = me
    ? `<h1>Create your profile</h1><p>BITS ${campuses[me.campusId].name} · ${esc(me.email)}</p>${profileForm(data)}<button data-act="logout" class="link">Sign out</button>`
    : data.googleClientId
      ? `<h1>Welcome to CampusHelp</h1>
    <p>Ask for help, share rides and find study partners on campus. Sign in with your BITS Google account to get started.</p>
    <div class="campus-list">${Object.values(campuses)
      .map((c) => '<span>' + c.name + '</span>')
      .join('')}</div>
    <div id="google-signin" aria-live="polite">Loading Google sign-in…</div>
    <div class="error-text" role="alert"></div>
    <small>We use your verified college email to assign your campus and save it with your Google account ID for sign-in. Other students see your display name on posts. <a href="/privacy.html">Privacy policy</a></small>`
      : email
        ? `<h1>Enter your code</h1><p>${preview ? 'Demo sign-in for' : 'We sent a six-digit code to'} <b>${esc(email)}</b>.</p>
    ${preview ? `<p class="note">Local demo code <b>${esc(preview)}</b>. No email was sent.</p>` : ''}
    <form data-form="verify"><label>Verification code<input name="code" placeholder="000000" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required></label>
      ${submit('Verify & continue')}</form><button data-act="resetEmail" class="link">Use another email or resend</button>`
        : `<h1>Welcome to CampusHelp</h1><p>Use your BITS student email. Your email determines which campus you join.</p>
    <div class="campus-list">${Object.values(campuses)
      .map((c) =>
        data.demo
          ? `<button type="button" data-act="sampleEmail" data-value="${c.id}">${c.name}</button>`
          : `<span>${c.name}</span>`,
      )
      .join('')}</div>
    <form data-form="code"><label>College email<input type="email" required autocomplete="email" name="email" placeholder="f20240001@${campuses.HYD.domain}"></label>
      ${submit(data.demo ? 'Get demo code' : 'Send sign-in code', 'mail')}</form>
      ${data.demo ? `<small>Local demo. Tap a campus to fill in a sample email.</small><button class="link" data-act="switch">Try a demo profile</button>` : ''}`;
  return `<section class="auth"><div class="auth-art"></div><div class="auth-inner">${content}</div></section>`;
}

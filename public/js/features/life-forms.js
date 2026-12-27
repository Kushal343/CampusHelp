import { lifeKinds, sports, levels, playTimes } from '../../shared/campus-life.js';
import { campusTime, minute, day } from '../../shared/groups.js';
import { esc, open, icon, options, submit, placeInput } from '../ui.js';

export function chooseLife() {
  open(
    'Sports & polls',
    `<div class="study-choices">${Object.entries(lifeKinds)
      .map(
        ([kind, [, label, symbol, info]]) =>
          `<button data-act="lifeKind" data-kind="${kind}"><span class="life-${kind}">${icon(symbol, 22)}</span><div><b>${label}</b><small>${info}</small></div>${icon('chevron-right', 16)}</button>`,
      )
      .join('')}</div>`,
    'lifeChoices',
  );
}
function dateField(name, label, defaultTime = '') {
  return `<label>${label} (IST)<input name="${name}" type="datetime-local" required min="${campusTime(Date.now() + minute)}" value="${defaultTime}"></label>`;
}
function pollForm(me) {
  return `<label>Question<input name="title" maxlength="120" required placeholder="What should we do next weekend?"></label>
 <label>Audience<select name="scope"><option value="campus">Campus-wide</option>
 <option value="hostel" ${me.hostel ? '' : 'disabled'}>My hostel${me.hostel ? ' · ' + esc(me.hostel) : ''}</option></select></label>
 <small>${me.hostel ? 'Hostel polls are visible to students who list the same hostel.' : 'Set your hostel under Account → Edit profile to create a hostel poll.'}</small>
 <label>Choices<textarea name="choices" rows="4" maxlength="490" placeholder="One per line, 2–6 choices" required></textarea></label>
 ${dateField('deadline', 'Voting ends', campusTime(Date.now() + day))}
 <small>One vote per account. Students see the totals and their own choice.</small>
 ${submit('Publish poll', 'send')}`;
}
function sportsForm(kind, sport) {
  const match = kind === 'match';
  return `<div class="pair"><label>Sport<select name="sport" required><option value="">Choose sport</option>${options(sports, sport)}</select></label>
 <label>Skill level<select name="level">${options(levels)}</select></label></div>
 <label>Title<input name="title" required maxlength="120" placeholder="${match ? 'Friday football, five a side' : 'Looking for a regular doubles partner'}"></label>
 <label>Meeting point${placeInput('place')}</label>
 ${
   match
     ? `${dateField('starts', 'Match starts')}
 <div class="pair"><label>Total players<input name="capacity" type="number" min="2" max="50" required value="4"></label>
 <label>Already playing<input name="reserved" type="number" min="1" max="49" required value="1"></label></div>
 <small>Include yourself and any friends already playing. <b class="remaining">3 spots open</b></small>`
     : `<label>Preferred time<select name="availability">${options(playTimes)}</select></label>
 <small>Review requests and accept one partner to open a private chat.</small>`
 }
 <label>Details (optional)<textarea name="body" maxlength="800" placeholder="Equipment, schedule or playing preferences"></textarea></label>
 ${submit(match ? 'Create match' : 'Post partner request', 'send')}`;
}
export function lifeForm(kind, sport, me) {
  open(
    lifeKinds[kind][1],
    `<form data-form="lifePost" data-kind="${kind}">${kind === 'poll' ? pollForm(me) : sportsForm(kind, sport)}</form>`,
    'lifeForm',
  );
}
export function updateSpots(form) {
  const { capacity, reserved } = form.elements;
  const left = capacity.valueAsNumber - reserved.valueAsNumber;
  form.querySelector('.remaining').textContent =
    left > 0 ? left + (left === 1 ? ' spot open' : ' spots open') : 'Leave at least one spot open.';
}

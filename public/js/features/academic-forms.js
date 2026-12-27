import { subjects, times, modes, teamTypes } from '../../shared/academics.js';
import { open, esc, icon, options, submit } from '../ui.js';
import { courseList } from './academics.js';

export function choosePost() {
  open(
    'New academic post',
    `<div class="study-choices">${Object.entries(subjects)
      .map(
        ([kind, [, label, symbol, info]]) =>
          `<button data-act="academicKind" data-kind="${kind}"><span class="study-${kind}">${icon(symbol, 22)}</span><div><b>${label}</b><small>${info}</small></div>${icon('chevron-right', 16)}</button>`,
      )
      .join('')}</div>`,
    'studyChoices',
  );
}

function additional(kind) {
  if (kind === 'partner')
    return `<div class="pair"><label>Study time<select name="availability">${options(times, 'Flexible')}</select></label>
 <label>Study mode<select name="mode">${options(modes, 'Either')}</select></label></div><small>You approve one student before opening a private chat.</small>`;
  return `<label>Project type<select name="teamType">${options(teamTypes)}</select></label>
 <label>Skills needed<input name="skills" placeholder="Python, design, presenting" maxlength="120" required></label>
 <label>Team size including you<input type="number" name="capacity" required min="2" max="20" value="4"></label>`;
}
export function academicForm(kind, course, posts) {
  open(
    subjects[kind][1],
    `<form data-form="academicPost" data-kind="${kind}">
 <label>Course or subject<input name="course" list="studyCourses" maxlength="60" placeholder="e.g. CS F111" required value="${esc(course)}"></label>
 <datalist id="studyCourses">${options(courseList(posts))}</datalist>
 <label>Title<input name="title" maxlength="100" required></label>
 <label>${kind === 'partner' ? 'What do you want to study together?' : 'Project idea and roles'}<textarea name="body" rows="4" maxlength="2000" required></textarea></label>
 ${additional(kind)}
 ${submit('Publish post', 'send')}</form>`,
    'academicPost',
  );
}

import { Page } from '../core/sections.js';
import { createBoardStore } from '../core/board-store.js';
import { api } from '../api.js';
import { $, dialog, open, options } from '../ui.js';
import { courseList } from './academics.js';
import { choosePost, academicForm } from './academic-forms.js';
import { academicDetails, confirmEnd } from './academic-details.js';

export function academicActions({ state, page, refresh, refreshFeed, setPage, toast }) {
  let current,
    sequence = 0;
  const store = createBoardStore({
    load: (since) => call({ action: 'list', since }),
    remove: (p) => p.closed,
  });
  const course = () => $('[name=academicCourse]')?.value || '';
  const call = (values) => api('academics', values);
  function reset() {
    store.reset();
    current = null;
    sequence++;
  }
  async function view(id, background = false) {
    const key = ++sequence;
    let result;
    try {
      result = await call({ action: 'details', id });
    } catch (error) {
      if (key !== sequence || (background && !dialog.open)) return;
      if (error.status === 404)
        return open('Post closed', '<p>This post is no longer available.</p>', 'gone');
      throw error;
    }
    if (
      key !== sequence ||
      (background &&
        (!dialog.open || dialog.dataset.view !== 'academicDetails' || current?.id !== id))
    )
      return;
    current = result.post;
    academicDetails(result, state().me.id, background);
  }
  async function sync() {
    const showing = () => dialog.open && dialog.dataset.view === 'academicDetails';
    if (page() !== Page.academics && !showing()) return;
    const updated = await store.update(state().academicVersion);
    if (updated && page() === Page.academics) {
      const select = $('[name=academicCourse]');
      select.innerHTML =
        '<option value="">All courses</option>' + options(courseList(store.rows), course());
      refreshFeed();
    }
    if (showing()) {
      const p = store.rows.find((row) => row.id === current.id);
      if (!p) return open('Post closed', '<p>This post is no longer available.</p>', 'gone');
      if (p.revision !== current.revision) await view(p.id, true);
    }
  }
  async function change(values) {
    const user = state().me.id;
    const { id } = await call(values);
    if (user !== state().me?.id) return;
    dialog.close();
    if (values.action === 'post') setPage(Page.academics, 'My posts');
    await refresh();
    if (['close', 'leave'].includes(values.action))
      return toast(values.action === 'close' ? 'Post closed.' : 'You left this post.');
    await view(id);
  }
  const actions = {
    newAcademic: choosePost,
    academicKind: (button) => academicForm(button.dataset.kind, course(), store.rows),
    viewAcademic: (button) => view(Number(button.closest('[data-id]').dataset.id)),
    academicAction: (button) => {
      const { action, value } = button.dataset;
      if (['confirmClose', 'confirmLeave'].includes(action))
        return confirmEnd(current, action === 'confirmLeave');
      return change({ action, id: current.id, user: Number(value) });
    },
  };
  const forms = {
    academicPost: (form) =>
      change({
        action: 'post',
        kind: form.dataset.kind,
        ...Object.fromEntries(new FormData(form)),
      }),
    academicResponse: (form) =>
      change({
        action: form.dataset.action,
        id: current.id,
        ...Object.fromEntries(new FormData(form)),
      }),
  };
  return {
    actions,
    forms,
    view,
    sync,
    reset,
    course,
    get ready() {
      return store.ready;
    },
    get posts() {
      return store.rows;
    },
  };
}

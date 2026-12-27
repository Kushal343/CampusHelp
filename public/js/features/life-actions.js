import { Page } from '../core/sections.js';
import { createBoardStore } from '../core/board-store.js';
import { api } from '../api.js';
import { $, dialog, open } from '../ui.js';
import { ended } from '../../shared/campus-life.js';
import { lifeForm, chooseLife } from './life-forms.js';
import { lifeDetails, confirmLife } from './life-details.js';

export function lifeActions({ state, page, refresh, refreshFeed, setPage, toast }) {
  let current,
    sequence = 0,
    wasEnded = false;
  const store = createBoardStore({ load: (since) => call({ action: 'list', since }) });
  const sport = () => $('[name=lifeSport]')?.value || '';
  const call = (body) => api('life', body);
  const showing = () => dialog.open && dialog.dataset.view === 'lifeDetails';
  function reset() {
    sequence++;
    current = null;
    store.reset();
    if (dialog.open && dialog.dataset.view.startsWith('life')) dialog.close();
  }
  async function view(id, background = false) {
    const key = ++sequence;
    let p;
    try {
      p = await call({ action: 'details', id });
    } catch (err) {
      if (key !== sequence) return;
      if (err.status === 404)
        return open(
          'Post unavailable',
          '<p>This post is no longer available to your profile.</p>',
          'gone',
        );
      throw err;
    }
    if (key !== sequence || (background && (!showing() || current?.id !== id))) return;
    current = p;
    wasEnded = ended(p);
    lifeDetails(p, state().me, background);
  }
  async function sync() {
    if (page() !== Page.life && !showing()) return;
    const updated = await store.update(state().lifeVersion);
    if (updated && page() === Page.life) refreshFeed();
    if (
      showing() &&
      (store.rows.find((p) => p.id === current.id)?.revision !== current.revision ||
        wasEnded !== ended(current))
    )
      await view(current.id, true);
  }
  async function change(values) {
    const { me } = state();
    const { id } = await call(values);
    if (state().me?.id !== me.id || state().me.hostel !== me.hostel) return;
    dialog.close();
    if (values.action === 'post') setPage(Page.life, 'My activity');
    await refresh();
    if (values.action === 'leave') return toast('You left this game.');
    if (values.action === 'close' && current?.kind !== 'poll') return toast('Post closed.');
    await view(id);
  }
  const actions = {
    newLife: chooseLife,
    lifeKind: (button) => lifeForm(button.dataset.kind, sport(), state().me),
    viewLife: (button) => view(Number(button.closest('[data-id]').dataset.id)),
    lifeAction: (button) => {
      const { action, value } = button.dataset;
      if (['confirmClose', 'confirmLeave'].includes(action)) return confirmLife(current, action);
      return change({ action, id: current.id, user: Number(value), choice: Number(value) });
    },
  };
  const forms = {
    lifePost: (form) => {
      const fields = Object.fromEntries(new FormData(form));
      if (fields.choices)
        fields.choices = fields.choices
          .split(/\r?\n/)
          .map((v) => v.trim())
          .filter(Boolean);
      return change({ action: 'post', kind: form.dataset.kind, ...fields });
    },
    lifeResponse: (form) =>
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
    sport,
    get ready() {
      return store.ready;
    },
    get posts() {
      return store.rows;
    },
  };
}

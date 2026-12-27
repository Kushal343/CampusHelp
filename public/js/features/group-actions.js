import { Page } from '../core/sections.js';
import { api } from '../api.js';
import { dialog } from '../ui.js';
import { viewGroup } from './groups.js';
import {
  chooseGroup,
  newGroup,
  orderCart,
  confirmGroup,
  updateCart,
  groupValues,
} from './group-forms.js';
import { newRoute, confirmDelete, scheduleValues } from './schedules.js';

export function groupActions({ state, refresh, setPage, toast }) {
  const idOf = (button) => Number(button.closest('[data-id]').dataset.id);
  const openGroup = (id) => viewGroup(id, state().me);
  function routes() {
    dialog.close();
    setPage(Page.groups, 'Recurring routes');
  }
  async function changeGroup(values) {
    const { id } = await api('groups', values);
    dialog.close();
    await refresh();
    if (values.action === 'create') setPage(Page.groups, 'My groups');
    if (values.action === 'leave') toast('You left the group.');
    else await openGroup(id);
  }
  const actions = {
    chooseGroup,
    newGroup: (btn) => newGroup(btn.dataset.kind),
    viewGroup: (btn) => openGroup(idOf(btn)),
    cart: async (btn) =>
      orderCart(await api('groups', { action: 'details', id: idOf(btn) }), state().me),
    addLine: (btn) => updateCart(btn.form, btn),
    removeLine: (btn) => updateCart(btn.form, btn),
    confirmGroup: (btn) =>
      confirmGroup(
        state().plans.find((p) => p.id === idOf(btn)),
        btn.dataset.mode,
      ),
    groupAction: (btn) => changeGroup({ action: btn.dataset.mode, id: idOf(btn) }),
    routes,
    newRoute: () => newRoute(state()),
    deleteRoute: (btn) => confirmDelete(idOf(btn)),
    schedule: async (btn) => {
      await api('schedules', { id: idOf(btn), action: btn.dataset.mode });
      dialog.close();
      await refresh();
      if (btn.dataset.mode === 'skip') toast('Next trip skipped.');
    },
  };
  const forms = {
    group: (form) => changeGroup(groupValues(form)),
    groupChat: async (form) => {
      await api('groups', { action: 'message', id: idOf(form), body: form.elements.body.value });
      form.reset();
      await refresh();
    },
    schedule: async (form) => {
      await api('schedules', scheduleValues(form));
      await refresh();
      routes();
      toast('Recurring route saved.');
    },
  };
  return { actions, forms };
}

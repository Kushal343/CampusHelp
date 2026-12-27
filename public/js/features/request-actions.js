import { Page } from '../core/sections.js';
import { api } from '../api.js';
import { $, dialog, open } from '../ui.js';
import { ask, conversation, showRequest, reportDialog, scrollChat } from './requests.js';
import { rateDialog, showProfile } from './community.js';
import { postItem, confirmItem } from './items.js';
import { planPool } from './pools.js';
export function requestActions({ state, view, refresh, setPage, toast }) {
  let currentId;
  const requestById = (id) => state().requests?.find((r) => r.id === id);
  function details(id) {
    currentId = id;
    showRequest(state(), requestById(id));
  }
  function sync(old) {
    const data = state();
    if (dialog.open && dialog.dataset.view === 'details') {
      const r = requestById(currentId);
      const before = old.requests?.find((x) => x.id === currentId);
      const replies = (state) =>
        JSON.stringify(state.replies?.filter((x) => x.request === currentId));
      if (
        JSON.stringify(before) !== JSON.stringify(r) ||
        (r?.itemDate && replies(old) !== replies(data))
      )
        details(currentId);
      else if ($('.chat') && JSON.stringify(old.messages) !== JSON.stringify(data.messages)) {
        $('.chat').innerHTML = conversation(data, r);
        scrollChat();
      }
    }
  }
  const advance = async (button) => {
    const action = button.dataset.act;
    await api('action', { id: currentId, action });
    await refresh();
  };
  const askToClose = (button) => {
    const action = button.dataset.act;
    open(
      { release: 'Stop helping?', cancel: 'Cancel this request?' }[action],
      `<p>${action === 'release' ? 'The requester will be notified. If there’s time left, another student can help.' : 'This will close your request.'} Any chat messages will be deleted.</p>
        <button data-act="confirm" data-value="${action}" class="primary full">${{ release: 'Stop helping', cancel: 'Cancel request' }[action]}</button>
        <button class="link" data-act="details" data-id="${currentId}">Go back</button>`,
      'confirm',
    );
  };
  const confirm = async (button) => {
    const action = button.dataset.act;
    await api('action', {
      id: currentId,
      action: action === 'accept' ? action : button.dataset.value,
    });
    dialog.close();
    await refresh(true);
    if (action === 'accept') {
      setPage(Page.helping);
      details(currentId);
      toast('You’re helping! The requester has been notified.');
    } else toast('Request updated.');
  };
  const actions = {
    ask: () => {
      const data = state();
      ask(data, null, view.filter);
    },
    pool: (button) => {
      const data = state();
      planPool(data, button.dataset.ids.split(',').map(Number));
    },
    postItem: () => {
      postItem(view.filter);
    },
    confirmItem: (button) => {
      confirmItem(button.dataset.mode, currentId);
    },
    itemAction: async (button) => {
      const n = Number(button.dataset.value);
      const mode = button.dataset.mode;
      await api('items', { id: currentId, action: mode, reply: n });
      const confirmation = {
        resolve: 'Item marked as reunited.',
        reopen: 'Post reopened.',
        withdraw: 'Post withdrawn.',
      }[mode];
      if (confirmation) dialog.close();
      await refresh();
      if (confirmation) toast(confirmation);
    },
    details: (button) => {
      details(Number(button.closest('[data-id]').dataset.id));
    },
    rate: (button) => {
      if (button.closest('article')) currentId = Number(button.closest('article').dataset.id);
      rateDialog(requestById(currentId));
    },
    helperProfile: async () => {
      await showProfile({ request: currentId });
    },
    report: () => {
      const data = state();
      reportDialog(data, requestById(currentId));
    },
    travel: advance,
    return: advance,
    renew: advance,
    release: askToClose,
    cancel: askToClose,
    accept: confirm,
    confirm: confirm,
  };
  const forms = {
    rating: async (form, values) => {
      await api('rating', {
        id: currentId,
        stars: Number(values.stars),
        compliment: values.compliment || null,
      });
      await refresh();
      details(currentId);
    },
    pool: async (form) => {
      await api('pool', { ids: new FormData(form).getAll('ids').map(Number) });
      dialog.close();
      await refresh();
      setPage(Page.helping);
      toast('Pool accepted. Open each request for its own chat and handoff.');
    },
    item: async (form, values) => {
      await api('items', { ...values, action: 'post' });
      dialog.close();
      await refresh();
      setPage(Page.lost);
      toast('Posted to Lost & found.');
    },
    itemReply: async (form, values) => {
      await api('items', { action: 'reply', body: values.body, id: currentId });
      await refresh();
      toast('Private reply sent.');
    },
    report: async (form, values) => {
      await api('report', { ...values, subject: Number(values.subject), id: currentId });
      dialog.close();
      await refresh();
      toast('Report submitted for private review.');
    },
    pickup: async (form, values, name) => {
      const step =
        name === 'pickup'
          ? { action: 'pickup', spent: Number(values.spent || 0) }
          : { action: 'verify', code: values.code };
      await api('action', { id: currentId, ...step });
      await refresh();
    },
    verifyHandoff: (...args) => forms.pickup(...args),
    message: async (form, values) => {
      await api('action', { action: 'message', id: currentId, text: values.text });
      form.reset();
      await refresh();
      form.elements.text.focus();
    },
    ask: async (form, values) => {
      if (values.category === 'Borrow') {
        values.loanMinutes = Number(values.loanMinutes);
        values.pickup = values.meet;
      }
      await api('request', {
        ...values,
        duration: Number(values.duration),
        spendLimit: Number(values.spendLimit || 0),
      });
      dialog.close();
      await refresh();
      setPage(Page.requests);
      toast('Your request is in the campus feed.');
    },
  };
  return { actions, forms, details, sync };
}

import { Page } from '../core/sections.js';
import { api } from '../api.js';
import { dialog, open } from '../ui.js';
import { newListing, listingValues, wishDialog, offerDialog } from './market-forms.js';
import { listingDialog, confirmMarket } from './market-details.js';

export function marketActions({ state, controls, refresh, setPage, toast }) {
  let current = null;
  async function view(id, background = false) {
    const me = state().me;
    const result = await api('market', { action: 'details', id });
    if (state().me?.id !== me.id) return;
    if (
      background &&
      (!dialog.open ||
        dialog.dataset.view !== 'marketDetails' ||
        Number(dialog.dataset.listing) !== id)
    )
      return;
    current = result;
    listingDialog(current, me, background);
  }
  async function sync() {
    if (!dialog.open || dialog.dataset.view !== 'marketDetails') return;
    const id = Number(dialog.dataset.listing);
    const listing = state().listings.find((l) => l.id === id);
    if (!listing)
      return open('Item unavailable', '<p>This listing is no longer available.</p>', 'gone');
    if (listing.revision !== Number(dialog.dataset.revision) || current?.expires <= Date.now())
      await view(id, true);
  }
  async function change(values) {
    const { id } = await api('market', values);
    dialog.close();
    await refresh();
    if (values.action === 'post') setPage(Page.market, 'My activity');
    await view(id);
  }
  function offerFor(button) {
    const id = Number(button.closest('[data-offer]')?.dataset.offer);
    return current.offers.find((o) => o.id === id);
  }
  const actions = {
    viewListing: (button) => view(Number(button.closest('[data-id]').dataset.id)),
    newListing: () => newListing(controls().filter),
    relist: () => newListing(null, current.listing),
    newWish: () => {
      const { query, category, filter } = controls();
      wishDialog(query, category, filter);
    },
    removeWish: async (button) => {
      await api('market', { action: 'removeWish', id: Number(button.dataset.id) });
      await refresh();
      toast('Wish removed.');
    },
    makeOffer: () => offerDialog(current.listing),
    marketAction: (button) => {
      const action = button.dataset.mode;
      const offer = offerFor(button);
      if (action === 'counter') return offerDialog(current.listing, offer);
      if (['accept', 'withdrawListing', 'cancel'].includes(action) && !button.dataset.confirmed) {
        confirmMarket(action, current.listing, offer);
        return;
      }
      return change({ action, id: current.listing.id, offer: offer?.id, version: offer?.version });
    },
  };
  const forms = {
    listing: async (form) => change(await listingValues(form)),
    wish: async (form) => {
      const values = Object.fromEntries(new FormData(form));
      await api('market', { action: 'wish', ...values, maxPrice: Number(values.maxPrice) });
      dialog.close();
      await refresh();
      setPage(Page.market, 'Wishlist');
      toast('Wish saved. New matches will appear in notifications.');
    },
    offer: (form) =>
      change({
        id: Number(form.dataset.id),
        action: form.dataset.offer ? 'counter' : 'offer',
        offer: Number(form.dataset.offer),
        version: Number(form.dataset.version),
        amount: Number(form.elements.amount?.value ?? 0),
        days: Number(form.elements.days?.value ?? 1),
      }),
    marketVerify: (form) =>
      change({
        action: 'verify',
        id: current.listing.id,
        offer: offerFor(form).id,
        code: form.elements.code.value,
      }),
    marketChat: async (form) => {
      await api('market', {
        action: 'message',
        id: current.listing.id,
        offer: offerFor(form).id,
        body: form.elements.body.value,
      });
      form.reset();
      await refresh();
    },
  };
  return { actions, forms, sync, view };
}

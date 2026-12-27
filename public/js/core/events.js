import { $, dialog } from '../ui.js';
import { updateSpots } from '../features/life-forms.js';
import { updateListing, showTotal } from '../features/market-forms.js';
import { updateCart } from '../features/group-forms.js';
import { updateSelection } from '../features/pools.js';
import { setBorrowing } from '../features/loans.js';
import { errorMessage } from '../components/feedback.js';

function handlers(features, type) {
  const result = Object.create(null);
  for (const feature of features)
    for (const [name, handler] of Object.entries(feature[type] || {})) {
      if (name in result) throw Error('Duplicate ' + type + ' handler ' + name);
      result[name] = handler;
    }
  return result;
}
function hideMenu() {
  const menu = $('.menu');
  if (menu) menu.hidden = true;
  $('.identity')?.setAttribute('aria-expanded', 'false');
}
export function bindEvents({ state, view, refresh, refreshFeed }, features) {
  const actions = handlers(features, 'actions');
  const forms = handlers(features, 'forms');
  let busy = false;
  async function execute(fn) {
    if (busy) return;
    busy = true;
    try {
      await fn();
    } catch (error) {
      errorMessage(error);
      refresh().catch(() => {});
    } finally {
      busy = false;
    }
  }
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (btn?.dataset.act !== 'menu') hideMenu();
    if (e.target === dialog) {
      const { left, right, top, bottom } = dialog.getBoundingClientRect();
      if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom)
        dialog.close();
    }
    if (btn) execute(() => actions[btn.dataset.act](btn));
  });
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    execute(async () => {
      const form = e.target;
      const btn = e.submitter;
      const name = form.dataset.form;
      const error = form.querySelector('.error-text');
      if (error) error.textContent = '';
      if (btn) {
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
      }
      try {
        await forms[name](form, Object.fromEntries(new FormData(form)), name);
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.removeAttribute('aria-busy');
        }
      }
    });
  });
  document.addEventListener('input', (e) => {
    if (e.target.form?.dataset.kind === 'match') updateSpots(e.target.form);
    if (e.target.form?.dataset.form === 'offer') showTotal(e.target.form);
    if (e.target.closest('.cart-row')) updateCart(e.target.form);
    if (e.target.name === 'itemSearch') {
      view.query = e.target.value;
      refreshFeed();
    }
  });
  document.addEventListener('change', (e) => {
    if (e.target.name === 'kind' && e.target.form?.dataset.form === 'listing')
      updateListing(e.target.form);
    if (['marketSort', 'marketCategory', 'academicCourse', 'lifeSport'].includes(e.target.name))
      refreshFeed();
    if (e.target.name === 'ids') updateSelection();
    if (e.target.name === 'category' && e.target.form?.dataset.form === 'ask')
      setBorrowing(e.target.form);
    if (e.target.name === 'mode' && e.target.form?.dataset.form === 'availability') {
      $('.checkin').hidden = e.target.value === 'busy';
      if (e.target.value === 'timed' && $('.checkin select[name=duration]'))
        $('.checkin select[name=duration]').value = '30';
    }
    if (e.target.name === 'sort') {
      if (e.target.value === 'Near me' && !state().areaActive) {
        e.target.value = view.sort;
        execute(() => actions.location());
        return;
      }
      view.sort = e.target.value;
      refreshFeed();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('.menu') && !$('.menu').hidden) {
      hideMenu();
      $('.identity').focus();
    }
  });

  return {
    execute,
    get busy() {
      return busy;
    },
  };
}

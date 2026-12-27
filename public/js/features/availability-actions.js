import { api } from '../api.js';
import { $, dialog } from '../ui.js';
import { subscribe, unsubscribe, locate } from '../device.js';
import { limitsDialog, resetLimits } from './limits.js';
import {
  availabilityDialog,
  tripDialog,
  tripsDialog,
  locationDialog,
  alerts,
} from './availability.js';
import { ask } from './requests.js';
export function availabilityActions({ state, view, refresh, toast }) {
  let locating = false;
  async function updateGPS(automatic = false) {
    const data = state(),
      me = data.me;
    if (locating || document.hidden || !me?.name || (automatic && !data.gps?.local)) return;
    const user = me.id;
    locating = true;
    try {
      const fix = await locate();
      if (
        document.hidden ||
        user !== state().me?.id ||
        (!automatic && (!dialog.open || dialog.dataset.view !== 'location'))
      )
        return;
      await api('gps', { user, automatic, ...fix });
      await refresh();
      if (!automatic && dialog.open && dialog.dataset.view === 'location') {
        dialog.close();
        if (!state().pushEnabled) alerts(state());
        else
          toast(
            state().gps?.places.length
              ? 'GPS check-in updated.'
              : 'GPS on. No pickup points in range.',
          );
      }
    } catch (error) {
      if (error.denied && user === state().me?.id && state().gps?.local) {
        await api('gps', { user, stop: true });
        await refresh();
      }
      if (!automatic) throw error;
      if (error.denied) toast('Location access revoked. GPS check-in cleared.');
    } finally {
      locating = false;
    }
  }

  const pushAction = async (button) => {
    const data = state();
    const me = state().me;
    const action = button.dataset.act;
    const original = button.textContent;
    button.disabled = true;
    button.textContent =
      action === 'enable'
        ? 'Connecting to push service…'
        : action === 'disable'
          ? 'Turning off…'
          : 'Sending test…';
    $('dialog .error-text').textContent = '';
    $('dialog .test-status').textContent = '';
    try {
      if (action === 'testPush') {
        await api('push', { user: me.id, test: true });
        if ($('.test-status'))
          $('.test-status').textContent = 'Test sent. Check your device’s notifications.';
      } else {
        if (action === 'enable') await subscribe(api, me.id, data.pushKey);
        else await unsubscribe(api, me.id);
        await refresh();
        if (dialog.open && dialog.dataset.view === 'alerts') alerts(state());
      }
    } finally {
      button.disabled = false;
      button.textContent = original;
    }
  };
  const actions = {
    availability: () => {
      const data = state();
      availabilityDialog(data);
    },
    trip: () => {
      const data = state();
      tripDialog(data);
    },
    trips: () => {
      const data = state();
      tripsDialog(data);
    },
    routeAsk: (button) => {
      const data = state();
      const n = Number(button.dataset.value);
      const trip = data.trips.find((t) => t.user === n && t.until > Date.now());
      if (trip) ask(data, trip);
      else tripsDialog(data);
    },
    endTrip: async () => {
      await api('availability', { mode: 'busy' });
      dialog.close();
      await refresh(true);
      toast('Trip ended. Your status is Busy.');
    },
    limits: () => {
      const data = state();
      limitsDialog(data);
    },
    resetLimits: (button) => {
      resetLimits(button.form);
    },
    location: () => {
      const data = state();
      locationDialog(data);
    },
    gps: async (button) => {
      button.disabled = true;
      button.textContent = 'Getting your location…';
      try {
        await updateGPS();
      } finally {
        button.disabled = false;
        button.textContent = 'Use my GPS location';
      }
    },
    stopGps: async () => {
      const me = state().me;
      await api('gps', { user: me.id, stop: true });
      dialog.close();
      view.sort = 'Newest first';
      await refresh(true);
      toast('GPS off. Check-in cleared.');
    },
    alerts: async () => {
      const data = state();
      alerts(data);
      if (data.alerts.length) {
        await api('read', { through: data.alerts[0].id });
        await refresh();
      }
    },
    enable: pushAction,
    disable: pushAction,
    testPush: pushAction,
  };
  const forms = {
    limits: async (form, values) => {
      const limits = Object.fromEntries(
        Object.entries(values).map(([key, value]) => [key, Number(value)]),
      );
      await api('invite-limits', limits);
      dialog.close();
      await refresh();
      toast(limits.dailyLimit ? 'Invitation limits saved.' : 'Nearby invitations paused.');
    },
    availability: async (form, values, name) => {
      values.preferences = new FormData(form).getAll('preferences');
      if (name === 'trip') {
        values.mode = 'trip';
        values.capacity = Number(values.capacity);
      }
      if (values.duration) values.duration = Number(values.duration);
      if (values.mode === 'busy') {
        delete values.place;
        if (!values.preferences.length) delete values.preferences;
      }
      await api('availability', values);
      dialog.close();
      await refresh(true);
      if (name === 'trip') tripDialog(state());
      else toast(values.mode === 'busy' ? 'Nearby alerts are off.' : 'Availability saved.');
    },
    trip: (...args) => forms.availability(...args),
    location: async (form, values) => {
      await api('profile', { name: state().me.name, ...values, duration: Number(values.duration) });
      dialog.close();
      await refresh(true);
      toast('Checked in for ' + values.duration + ' minutes.');
    },
  };
  function sync(old) {
    const data = state();
    if (!dialog.open) return;
    if (dialog.dataset.view === 'trips' && JSON.stringify(old.trips) !== JSON.stringify(data.trips))
      tripsDialog(data);
    if (dialog.dataset.view === 'myTrip') tripDialog(data);
  }
  return { actions, forms, updateGPS, sync };
}

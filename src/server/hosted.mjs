import { waitUntil } from '@vercel/functions';
import { send } from '@vercel/queue';
import { createApp } from './app.mjs';
import { createHandler } from './http.mjs';

const app = createApp({ serverless: true, background: waitUntil });

// The database owns the schedule. Only enqueue the next wake-up, and let
// the consumer recheck the due time for cancellations or changes.
let queued;
async function schedule() {
  const due = app.nextDue();
  if (due == null || (queued === due && due > Date.now())) return;
  const delaySeconds = Math.min(6 * 86400, Math.max(1, Math.ceil((due - Date.now()) / 1000)));
  await send(
    'campus-maintenance',
    {},
    {
      delaySeconds,
      retentionSeconds: 7 * 86400,
      idempotencyKey: 'wake-' + due + '-' + Math.floor(Date.now() / 86400000),
    },
  );
  queued = due;
}
export async function maintain() {
  queued = undefined;
  app.maintain();
  await schedule();
}

let lastSweep = 0;
export const serve = createHandler(async (path, body, req, res) => {
  if (Date.now() - lastSweep > 60000) {
    app.maintain();
    lastSweep = Date.now();
  }
  const result = await app.router(path, body, req, res);
  if (req.method === 'POST' || !queued || queued <= Date.now())
    waitUntil(
      schedule().catch(() => {
        queued = undefined;
        console.error('Could not schedule campus maintenance.');
      }),
    );
  return result;
});

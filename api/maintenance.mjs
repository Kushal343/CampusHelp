import { QueueClient } from '@vercel/queue';

const queue = new QueueClient();
export default queue.handleNodeCallback(async () => {
  if (process.env.VERCEL_ENV !== 'production') return;
  const { maintain } = await import('../src/server/hosted.mjs');
  await maintain();
});

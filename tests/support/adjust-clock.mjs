// Start each integration test at noon in Hyderabad, independent of the host clock.
let time = Date.parse('2026-01-01T12:00:00+05:30');
Date.now = () => time;
process.on('message', (ms) => {
  time += ms;
  process.send('advanced');
});
await import('../../server.mjs');

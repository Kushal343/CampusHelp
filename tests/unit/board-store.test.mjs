import assert from 'node:assert/strict';
import test from 'node:test';
import { createBoardStore } from '../../public/js/core/board-store.js';
test('board merges changed rows, skips unchanged versions and supports different closure rules', async () => {
  const loads = [];
  const load = async (since) => {
    loads.push(since);
    return since
      ? [
          { id: 2, closed: 1 },
          { id: 1, title: 'Edited' },
        ]
      : [{ id: 1 }, { id: 2 }];
  };
  const academic = createBoardStore({ load, remove: (row) => row.closed });
  await academic.update(2);
  assert.deepEqual(
    academic.rows.map((r) => r.id),
    [2, 1],
  );
  assert.equal(await academic.update(2), false);
  await academic.update(4);
  assert.deepEqual(academic.rows, [{ id: 1, title: 'Edited' }]);
  assert.deepEqual(loads, [0, 2]);
  const life = createBoardStore({ load });
  await life.update(2);
  await life.update(4);
  assert.equal(life.rows[0].closed, 1);
});
test('a delayed board response cannot leak posts across a profile or hostel switch', async () => {
  let finish;
  const board = createBoardStore({
    load: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  const pending = board.update(4);
  board.reset();
  finish([{ id: 5 }]);
  assert.equal(await pending, false);
  assert.deepEqual(board.rows, []);
  assert.equal(board.ready, false);
});

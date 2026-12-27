// Boards use numeric revisions. Reset invalidates any response from an earlier account or audience.
export function createBoardStore({ load, remove = () => false }) {
  let rows = [],
    version,
    epoch = 0;
  function reset() {
    epoch++;
    rows = [];
    version = undefined;
  }
  async function update(next) {
    if (next === version) return false;
    const ticket = ++epoch;
    const since = version < next ? version : 0;
    const changes = await load(since);
    if (ticket !== epoch) return false;
    const byId = new Map(since ? rows.map((row) => [row.id, row]) : []);
    for (const row of changes) {
      if (remove(row)) byId.delete(row.id);
      else byId.set(row.id, row);
    }
    rows = [...byId.values()].sort((a, b) => b.id - a.id);
    version = next;
    return true;
  }
  return {
    update,
    reset,
    get rows() {
      return rows;
    },
    get ready() {
      return version !== undefined;
    },
  };
}

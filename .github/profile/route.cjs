// Plan the rabbit's loop over the calendar. Knows only the grid, not how it is drawn.
const LEVELS = [1, 2, 3, 4];
const DIRECTIONS = [[1, 0], [0, 1], [0, -1], [-1, 0]];
const key = ([x, y]) => `${x},${y}`;
const same = (a, b) => a !== null && b !== null && a[0] === b[0] && a[1] === b[1];

/**
 * Collect hearts from the lightest level to the darkest, then return to the start.
 * The rabbit may use the one-cell margin around the grid, never crosses a heart darker
 * than the level being collected, and never steps straight back to the cell it came from.
 *
 * hearts: [{ x, y, level }] with 0 <= x < columns, 0 <= y < rows and level 1 to 4.
 * Returns path (cells, one per step) and picked ([{ step, heart }] in collection order).
 */
function planRoute(hearts, columns, rows) {
  const start = [-1, -1];
  const left = new Map(hearts.map(heart => [key([heart.x, heart.y]), heart]));
  const inside = ([x, y]) => x >= -1 && x <= columns && y >= -1 && y <= rows;
  const onMargin = ([x, y]) => x === -1 || x === columns || y === -1 || y === rows;
  const levelAt = cell => left.get(key(cell))?.level ?? 0;

  // Breadth-first search over (cell, previous cell), so that turning back can be ruled out.
  // passHearts: whether the search may continue through hearts that are not the goal.
  function search(from, level, isGoal, passHearts) {
    const queue = [{ ...from, parent: null }];
    const seen = new Set([`${key(from.cell)}|${from.previous && key(from.previous)}`]);
    for (const state of queue) {
      const { cell, previous, parent } = state;
      if (parent) {
        if (isGoal(state)) {
          const steps = [];
          for (let node = state; node.parent; node = node.parent) steps.push(node.cell);
          return steps.reverse();
        }
        if (!passHearts && levelAt(cell)) continue;
      }
      // Prefer going straight on among equally short routes.
      const straight = previous && [cell[0] - previous[0], cell[1] - previous[1]];
      const directions = straight
        ? [...DIRECTIONS].sort((a, b) => same(b, straight) - same(a, straight))
        : DIRECTIONS;
      for (const [dx, dy] of directions) {
        const next = [cell[0] + dx, cell[1] + dy];
        if (!inside(next) || same(next, previous) || levelAt(next) > level) continue;
        const id = `${key(next)}|${key(cell)}`;
        if (seen.has(id)) continue;
        seen.add(id);
        queue.push({ cell: next, previous: cell, parent: state });
      }
    }
    return null;
  }

  const path = [start];
  const picked = [];
  let current = { cell: start, previous: null };
  function walk(steps) {
    for (const cell of steps) {
      current = { cell, previous: current.cell };
      path.push(cell);
      const heart = left.get(key(cell));
      if (!heart) continue;
      left.delete(key(cell));
      picked.push({ step: path.length - 1, heart });
    }
  }

  for (const level of LEVELS) {
    // Leave a heart for a later level when taking it now would end in a dead end.
    const canTake = state => levelAt(state.cell) > 0 &&
      (onMargin(state.cell) || search(state, level, next => onMargin(next.cell), true) !== null);
    for (let steps; (steps = search(current, level, canTake, false));) walk(steps);
  }
  if (left.size) throw new Error("The rabbit could not reach every heart.");

  // Arrive so that the first step of the next lap is not a step back either.
  if (picked.length) {
    walk(search(current, 4, state => same(state.cell, start) && !same(state.previous, path[1]), true));
  }
  return { path, picked };
}

module.exports = { planRoute };

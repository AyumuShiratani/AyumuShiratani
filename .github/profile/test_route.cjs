const assert = require("node:assert/strict");
const { test } = require("node:test");
const { planRoute } = require("./route.cjs");

const same = (a, b) => a[0] === b[0] && a[1] === b[1];

// Small deterministic generator, so that a failing calendar can be reproduced from its seed.
function random(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function calendar(seed, columns, rows, density) {
  const next = random(seed);
  const hearts = [];
  for (let x = 0; x < columns; x++) {
    for (let y = 0; y < rows; y++) {
      if (next() < density) hearts.push({ x, y, level: 1 + Math.floor(next() * 4) });
    }
  }
  return hearts;
}

function check(hearts, columns, rows) {
  const { path, picked } = planRoute(hearts, columns, rows);
  assert.deepEqual(new Set(picked.map(({ heart }) => heart)), new Set(hearts));
  assert.equal(picked.length, hearts.length);
  for (const { step, heart } of picked) assert.deepEqual(path[step], [heart.x, heart.y]);
  for (let i = 1; i < path.length; i++) {
    assert.equal(Math.abs(path[i][0] - path[i - 1][0]) + Math.abs(path[i][1] - path[i - 1][1]), 1);
  }
  if (!hearts.length) return;
  assert.deepEqual(path[0], [-1, -1]);
  assert.deepEqual(path.at(-1), path[0]);
  // Include the seam between two laps.
  const laps = [...path, path[1]];
  for (let i = 2; i < laps.length; i++) assert.ok(!same(laps[i], laps[i - 2]), `turned back at ${i}`);
}

test("collects every heart once, never turns back and closes the loop", () => {
  for (const [columns, rows] of [[53, 7], [27, 16]]) {
    for (const density of [0.05, 0.4, 0.8, 1]) {
      for (let seed = 1; seed <= 3; seed++) check(calendar(seed, columns, rows, density), columns, rows);
    }
  }
});

test("handles a calendar with one heart, and one without hearts", () => {
  check([{ x: 0, y: 0, level: 1 }], 53, 7);
  check([{ x: 52, y: 6, level: 4 }], 53, 7);
  assert.deepEqual(planRoute([], 53, 7), { path: [[-1, -1]], picked: [] });
});

test("collects lighter hearts first", () => {
  const hearts = [4, 3, 2, 1].map((level, i) => ({ x: i * 2, y: 3, level }));
  assert.deepEqual(planRoute(hearts, 8, 7).picked.map(({ heart }) => heart.level), [1, 2, 3, 4]);
});

test("leaves a heart in a dead end until its darker neighbours are gone", () => {
  const hearts = [[3, 3, 1], [2, 3, 4], [4, 3, 4], [3, 2, 4]].map(([x, y, level]) => ({ x, y, level }));
  const order = planRoute(hearts, 8, 7).picked.map(({ heart }) => heart.level);
  assert.equal(order[0], 4);
});

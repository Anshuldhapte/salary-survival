// Route finding for tap-to-walk, as plain TypeScript (no three.js), so it can be tested.
// Play-testers said tapping to walk got them stuck on lamp posts, benches and trees,
// because the old walk went in a straight line. Now the city is laid over a grid of small
// squares; a square is "free" if the player could stand there. A* (the classic shortest-path
// search) finds a route through free squares, and the route is then straightened, so the
// player walks smoothly round obstacles instead of zig-zagging square by square.
// Cars are left out on purpose: they move, so the walker waits for them instead.

import { CITY_HALF } from "./world";
import { moveWithCollisions, PLAYER_RADIUS, type Rect } from "./move";

type P = { x: number; z: number };

const CELL = 0.5; // metres per grid square
const SIZE = Math.round((CITY_HALF * 2) / CELL) + 1;

let blocked: Uint8Array | null = null; // 1 = the player can't stand there. Built once, on first use.

const toCell = (v: number) => Math.min(SIZE - 1, Math.max(0, Math.round((v + CITY_HALF) / CELL)));
const toWorld = (c: number) => c * CELL - CITY_HALF;

/** Builds the grid once: a square is blocked if standing there would push the player out. */
function grid() {
  if (blocked) return blocked;
  blocked = new Uint8Array(SIZE * SIZE);
  for (let i = 0; i < SIZE; i++)
    for (let j = 0; j < SIZE; j++) {
      const x = toWorld(i);
      const z = toWorld(j);
      const q = moveWithCollisions(x, z, 0, 0);
      if (Math.hypot(q.x - x, q.z - z) > 0.01 || Math.abs(x) > CITY_HALF - 0.6 || Math.abs(z) > CITY_HALF - 0.6) blocked[i * SIZE + j] = 1;
    }
  return blocked;
}

// Things in the way for this one search only (cars stopped on the road), with some room to spare.
let extra: Rect[] = [];
const PAD = PLAYER_RADIUS + 0.3;
const inExtra = (x: number, z: number) =>
  extra.some((r) => Math.abs(x - r.x) < r.width / 2 + PAD && Math.abs(z - r.z) < r.depth / 2 + PAD);

const free = (i: number, j: number) =>
  i >= 0 && j >= 0 && i < SIZE && j < SIZE && grid()[i * SIZE + j] === 0 && (extra.length === 0 || !inExtra(toWorld(i), toWorld(j)));

/** The free square nearest to (i, j), searching outward ring by ring. */
function nearestFree(i: number, j: number): [number, number] | null {
  for (let r = 0; r < 12; r++)
    for (let di = -r; di <= r; di++)
      for (let dj = -r; dj <= r; dj++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        if (free(i + di, j + dj)) return [i + di, j + dj];
      }
  return null;
}

/** Can you walk straight from a to b without touching anything? (Checks every 0.25 m.) */
function clearLine(a: P, b: P) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25);
  for (let k = 1; k < steps; k++) {
    const t = k / steps;
    if (!free(toCell(a.x + (b.x - a.x) * t), toCell(a.z + (b.z - a.z) * t))) return false;
  }
  return true;
}

/**
 * The route from `from` to `to`, as a list of points to walk through (the last one is the
 * goal, moved to the nearest free spot if needed). Empty if there is no way there.
 * `avoid`: cars to walk round this time (used when a car is blocking the way).
 */
export function findPath(from: P, to: P, avoid: Rect[] = []): P[] {
  extra = avoid;
  try {
    return search(from, to);
  } finally {
    extra = [];
  }
}

function search(from: P, to: P): P[] {
  const start = nearestFree(toCell(from.x), toCell(from.z));
  const goal = nearestFree(toCell(to.x), toCell(to.z));
  if (!start || !goal) return [];
  const startId = start[0] * SIZE + start[1];
  const goalId = goal[0] * SIZE + goal[1];

  // A* with a small binary heap (fast enough for a 161 x 161 grid on a phone).
  const g = new Float32Array(SIZE * SIZE).fill(Infinity);
  const came = new Int32Array(SIZE * SIZE).fill(-1);
  const heap: [number, number][] = []; // [estimated total, cell id]
  const push = (f: number, id: number) => {
    heap.push([f, id]);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p][0] <= heap[k][0]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]];
      k = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        const r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]];
        k = m;
      }
    }
    return top;
  };
  // Distance guess that never overestimates on an 8-direction grid.
  const h = (i: number, j: number) => {
    const dx = Math.abs(i - goal[0]);
    const dz = Math.abs(j - goal[1]);
    return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz);
  };
  g[startId] = 0;
  push(h(start[0], start[1]), startId);
  while (heap.length) {
    const [, id] = pop();
    if (id === goalId) break;
    const i = Math.floor(id / SIZE);
    const j = id % SIZE;
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const ni = i + di;
        const nj = j + dj;
        if (!free(ni, nj)) continue;
        if (di && dj && (!free(i + di, j) || !free(i, j + dj))) continue; // no cutting corners
        const nid = ni * SIZE + nj;
        const cost = g[id] + (di && dj ? 1.4142 : 1);
        if (cost < g[nid]) {
          g[nid] = cost;
          came[nid] = id;
          push(cost + h(ni, nj), nid);
        }
      }
  }
  if (startId !== goalId && came[goalId] === -1) return [];

  // Walk back from the goal, then keep only the corners you can't see past.
  const cells: P[] = [];
  for (let id = goalId; id !== -1; id = came[id]) {
    cells.push({ x: toWorld(Math.floor(id / SIZE)), z: toWorld(id % SIZE) });
    if (id === startId) break;
  }
  cells.reverse();
  const route: P[] = [];
  let anchor: P = from;
  for (let k = 1; k < cells.length; k++) {
    if (!clearLine(anchor, cells[k])) {
      route.push(cells[k - 1]);
      anchor = cells[k - 1];
    }
  }
  route.push(cells[cells.length - 1]);
  return route;
}

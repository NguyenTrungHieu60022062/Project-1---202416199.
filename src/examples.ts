import { autoLayout, rng } from './layout';
import type { GNode, Instance, Problem } from './types';

interface Example {
  name: string;
  make: () => Instance;
}

type Raw = [string, string, number][];

const make = (nodes: [string, number, number][], edges: Raw, s: string, t: string) => (): Instance => ({
  graph: {
    nodes: nodes.map(([id, x, y]): GNode => ({ id, x, y })),
    edges: edges.map(([u, v, w], i) => ({ id: `e${i + 1}`, u, v, w })),
  },
  s,
  t,
});

export const EXAMPLES: Record<Problem, Example[]> = {
  flow: [
    {
      name: 'Mạng 6 đỉnh',
      make: make(
        [['1', 0, 150], ['2', 200, 0], ['3', 200, 300], ['4', 440, 0], ['5', 440, 300], ['6', 640, 150]],
        [['1', '2', 16], ['1', '3', 13], ['3', '2', 4], ['2', '4', 12], ['4', '3', 9], ['3', '5', 14], ['5', '4', 7], ['4', '6', 20], ['5', '6', 4]],
        '1',
        '6',
      ),
    },
    {
      name: 'Cần dùng cung ngược',
      make: make(
        [['s', 0, 150], ['a', 170, 0], ['b', 170, 300], ['c', 350, 0], ['d', 400, 300], ['e', 520, 0], ['t', 660, 150]],
        [['s', 'a', 10], ['s', 'b', 8], ['a', 'c', 6], ['a', 'd', 10], ['b', 'd', 8], ['c', 'e', 7], ['d', 't', 10], ['e', 't', 9]],
        's',
        't',
      ),
    },
    {
      name: 'Đích không tới được',
      make: make([['1', 0, 100], ['2', 180, 0], ['3', 180, 200], ['4', 380, 100]], [['1', '2', 5], ['1', '3', 4], ['4', '2', 3], ['4', '3', 6]], '1', '4'),
    },
  ],
  path: [
    {
      name: 'Đồ thị 6 đỉnh',
      make: make(
        [['1', 0, 150], ['2', 190, 0], ['3', 190, 300], ['4', 430, 0], ['5', 430, 300], ['6', 620, 150]],
        [['1', '2', 4], ['1', '3', 2], ['3', '2', 1], ['2', '4', 5], ['3', '4', 8], ['3', '5', 10], ['4', '5', 2], ['4', '6', 6], ['5', '6', 3]],
        '1',
        '6',
      ),
    },
    {
      name: 'Bản đồ 9 đỉnh',
      make: make(
        [['1', 0, 0], ['2', 210, 0], ['3', 420, 0], ['4', 0, 170], ['5', 210, 170], ['6', 420, 170], ['7', 0, 340], ['8', 210, 340], ['9', 420, 340]],
        [['1', '2', 3], ['2', '3', 7], ['1', '4', 2], ['2', '5', 1], ['3', '6', 2], ['4', '5', 6], ['5', '6', 4], ['4', '7', 3], ['5', '8', 5], ['6', '9', 3], ['7', '8', 2], ['8', '9', 4], ['6', '2', 1]],
        '1',
        '9',
      ),
    },
    {
      name: 'Không có đường đi',
      make: make([['1', 0, 100], ['2', 180, 0], ['3', 180, 200], ['4', 380, 100]], [['1', '2', 3], ['2', '3', 1], ['3', '1', 2], ['4', '2', 5]], '1', '4'),
    },
  ],
  mst: [
    {
      name: 'Đồ thị 7 đỉnh',
      make: make(
        [['1', 0, 0], ['2', 230, -40], ['3', 450, 20], ['4', 60, 190], ['5', 290, 160], ['6', 180, 330], ['7', 430, 310]],
        [['1', '2', 7], ['1', '4', 5], ['2', '3', 8], ['2', '4', 9], ['2', '5', 7], ['3', '5', 5], ['4', '5', 15], ['4', '6', 6], ['5', '6', 8], ['5', '7', 9], ['6', '7', 11]],
        '1',
        '',
      ),
    },
    {
      name: 'Nhiều cạnh bằng nhau',
      make: make(
        [['1', 0, 0], ['2', 220, 0], ['3', 440, 0], ['4', 0, 200], ['5', 220, 200], ['6', 440, 200]],
        [['1', '2', 2], ['2', '3', 2], ['1', '4', 1], ['2', '5', 2], ['3', '6', 1], ['4', '5', 2], ['5', '6', 3], ['1', '5', 3], ['2', '6', 3]],
        '1',
        '',
      ),
    },
  ],
};

/** Đồ thị ngẫu nhiên luôn chạy được: t tới được từ s, và đồ thị vô hướng luôn liên thông. */
export function randomInstance(problem: Problem, n: number, seed: number): Instance {
  const random = rng(seed);
  const pick = (k: number) => Math.floor(random() * k);
  const ids = Array.from({ length: n }, (_, i) => String(i + 1));
  const used = new Set<string>();
  const edges: Instance['graph']['edges'] = [];
  const add = (a: number, b: number) => {
    const key = problem === 'mst' ? [Math.min(a, b), Math.max(a, b)].join() : [a, b].join();
    // Tránh cặp cung ngược nhau để hình dễ nhìn; người dùng vẫn có thể tự thêm.
    if (a === b || used.has(key) || used.has([b, a].join())) return;
    used.add(key);
    edges.push({ id: `e${edges.length + 1}`, u: ids[a], v: ids[b], w: 1 + pick(problem === 'flow' ? 20 : 15) });
  };
  const reach = Math.max(2, Math.round(Math.sqrt(n)));
  for (let i = 1; i < n; i++) add(problem === 'mst' ? pick(i) : Math.max(0, i - 1 - pick(reach)), i);
  if (problem !== 'mst') for (let i = 1; i < n - 1; i++) if (!edges.some((e) => e.u === ids[i])) add(i, Math.min(n - 1, i + 1 + pick(reach)));
  const target = Math.min(Math.round(n * 1.6), (n * (n - 1)) / 2);
  for (let guard = 0; edges.length < target && guard < 500; guard++) {
    const a = pick(n);
    const b = Math.max(0, Math.min(n - 1, a + 1 + pick(problem === 'mst' ? n : reach + 1)));
    if (problem !== 'mst' && random() < 0.2) add(b, a);
    else add(a, b);
  }
  const s = ids[0];
  const t = problem === 'mst' ? '' : ids[n - 1];
  return { graph: { nodes: autoLayout(ids, edges, { s, t, seed }), edges }, s, t };
}

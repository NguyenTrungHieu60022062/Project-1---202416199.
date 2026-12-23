import { describe, expect, it } from 'vitest';
import { dijkstra } from '../src/algorithms/dijkstra';
import { edmondsKarp } from '../src/algorithms/edmondsKarp';
import { kruskal, prim } from '../src/algorithms/mst';
import { EXAMPLES, randomInstance } from '../src/examples';
import { rng } from '../src/layout';
import type { Graph, Instance, Run } from '../src/types';
import { components, validate } from '../src/validate';

/** Đồ thị ngẫu nhiên không ràng buộc: có thể rời nhau, có cung song song và cung ngược chiều. */
function wild(seed: number, n = 6, m = 11): Instance {
  const r = rng(seed);
  const nodes = Array.from({ length: n }, (_, i) => ({ id: String(i + 1), x: 0, y: 0 }));
  const edges: Graph['edges'] = [];
  while (edges.length < m) {
    const u = 1 + Math.floor(r() * n);
    const v = 1 + Math.floor(r() * n);
    if (u !== v) edges.push({ id: `e${edges.length}`, u: String(u), v: String(v), w: Math.floor(r() * 10) / (seed % 3 ? 1 : 10) });
  }
  return { graph: { nodes, edges }, s: '1', t: String(n) };
}

const answer = (run: Run) => run.steps.at(-1)!.result!;

function minCut({ graph, s, t }: Instance): number {
  const ids = graph.nodes.map((n) => n.id);
  let best = Infinity;
  for (let mask = 0; mask < 1 << ids.length; mask++) {
    const inS = new Set(ids.filter((_, i) => mask & (1 << i)));
    if (!inS.has(s) || inS.has(t)) continue;
    best = Math.min(best, graph.edges.reduce((x, e) => x + (inS.has(e.u) && !inS.has(e.v) ? e.w : 0), 0));
  }
  return best;
}

function bellmanFord({ graph, s, t }: Instance): number {
  const d = new Map(graph.nodes.map((n) => [n.id, n.id === s ? 0 : Infinity]));
  for (const _ of graph.nodes) for (const e of graph.edges) d.set(e.v, Math.min(d.get(e.v)!, d.get(e.u)! + e.w));
  return d.get(t)!;
}

function bruteTree(graph: Graph): number {
  let best = Infinity;
  const need = graph.nodes.length - 1;
  for (let mask = 0; mask < 1 << graph.edges.length; mask++) {
    const chosen = graph.edges.filter((_, i) => mask & (1 << i));
    if (chosen.length !== need || components({ nodes: graph.nodes, edges: chosen }).length > 1) continue;
    best = Math.min(best, chosen.reduce((x, e) => x + e.w, 0));
  }
  return best;
}

function checkSteps(run: Run, graph: Graph) {
  const nodeIds = new Set(graph.nodes.map((n) => n.id));
  const edgeIds = new Set(graph.edges.map((e) => e.id));
  for (const step of run.steps) {
    expect(Object.keys(step.nodes).every((k) => nodeIds.has(k))).toBe(true);
    expect(Object.keys(step.edges).every((k) => edgeIds.has(k))).toBe(true);
    expect(step.lines.every((l) => l >= 0 && l < run.pseudocode.length)).toBe(true);
    for (const p of step.panels) if (p.kind === 'table') for (const row of p.rows) expect(row.cells).toHaveLength(p.columns.length);
  }
  expect(run.steps.filter((x) => x.result)).toHaveLength(1);
}

const seeds = Array.from({ length: 60 }, (_, i) => i + 1);

describe('Edmonds-Karp', () => {
  it('cho mạng mẫu kết quả 23', () => {
    const { graph, s, t } = EXAMPLES.flow[0].make();
    expect(answer(edmondsKarp(graph, s, t)).value).toBe('23');
  });

  it('ví dụ cung ngược thật sự đi qua cung ngược', () => {
    const { graph, s, t } = EXAMPLES.flow[1].make();
    const run = edmondsKarp(graph, s, t);
    expect(run.steps.some((x) => Object.values(x.edges).includes('pathBack'))).toBe(true);
  });

  it.each(seeds)('bằng lát cắt nhỏ nhất khi duyệt hết, đồ thị %i', (seed) => {
    const inst = wild(seed);
    const run = edmondsKarp(inst.graph, inst.s, inst.t);
    checkSteps(run, inst.graph);
    expect(Number(answer(run).value)).toBeCloseTo(minCut(inst), 5);
    for (const step of run.steps) {
      for (const e of inst.graph.edges) {
        expect(step.flow![e.id]).toBeGreaterThanOrEqual(0);
        expect(step.flow![e.id]).toBeLessThanOrEqual(e.w);
      }
      for (const n of inst.graph.nodes) {
        if (n.id === inst.s || n.id === inst.t) continue;
        const net = inst.graph.edges.reduce((x, e) => x + (e.v === n.id ? step.flow![e.id] : 0) - (e.u === n.id ? step.flow![e.id] : 0), 0);
        expect(net).toBeCloseTo(0, 5);
      }
    }
  });
});

describe('Dijkstra', () => {
  it.each(seeds)('khớp Bellman-Ford, đồ thị %i', (seed) => {
    const inst = wild(seed, 7, 10);
    const run = dijkstra(inst.graph, inst.s, inst.t);
    checkSteps(run, inst.graph);
    const expected = bellmanFord(inst);
    if (expected === Infinity) expect(answer(run).ok).toBe(false);
    else {
      expect(Number(answer(run).value)).toBeCloseTo(expected, 5);
      const last = run.steps.at(-1)!;
      const length = inst.graph.edges.reduce((x, e) => x + (last.edges[e.id] === 'path' ? e.w : 0), 0);
      expect(length).toBeCloseTo(expected, 5);
    }
  });
});

describe('Cây khung nhỏ nhất', () => {
  const connected = seeds.map((seed) => wild(seed)).filter((x) => components(x.graph).length === 1);
  it('có đủ đồ thị liên thông để thử', () => expect(connected.length).toBeGreaterThan(20));
  it.each(connected.map((x, i) => [i, x] as const))('Kruskal và Prim khớp duyệt hết, đồ thị %i', (_, { graph }) => {
    const expected = bruteTree(graph);
    for (const run of [kruskal(graph), prim(graph, '3')]) {
      checkSteps(run, graph);
      expect(Number(answer(run).value)).toBeCloseTo(expected, 5);
      expect(Object.values(run.steps.at(-1)!.edges).filter((x) => x === 'path')).toHaveLength(graph.nodes.length - 1);
    }
  });
  it('nhận trọng số âm và đồ thị một đỉnh', () => {
    const graph: Graph = {
      nodes: ['1', '2', '3'].map((id) => ({ id, x: 0, y: 0 })),
      edges: [{ id: 'a', u: '1', v: '2', w: -3 }, { id: 'b', u: '2', v: '3', w: 1 }, { id: 'c', u: '1', v: '3', w: 2 }],
    };
    expect(answer(kruskal(graph)).value).toBe('−2');
    expect(answer(prim({ nodes: [graph.nodes[0]], edges: [] }, '1')).value).toBe('0');
  });
});

describe('Dữ liệu có sẵn', () => {
  it('mọi ví dụ và đồ thị ngẫu nhiên đều hợp lệ', () => {
    for (const problem of ['flow', 'path', 'mst'] as const) {
      for (const e of EXAMPLES[problem]) expect(validate(problem, e.make())).toEqual([]);
      for (let seed = 1; seed <= 20; seed++) {
        const inst = randomInstance(problem, 3 + (seed % 10), seed);
        expect(validate(problem, inst)).toEqual([]);
        expect(components(inst.graph)).toHaveLength(1);
        if (problem === 'path') expect(answer(dijkstra(inst.graph, inst.s, inst.t)).ok).toBe(true);
      }
    }
  });
});

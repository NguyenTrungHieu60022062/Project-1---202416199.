import type { EdgeState, GEdge, Graph, NodeState, Panel, Run, Step } from '../types';
import { byLabel, fmt, norm } from './util';

const PSEUDOCODE = [
  'f(u,v) ← 0 với mọi cung (u,v)',
  'lặp:',
  '  BFS trên Gf: Q ← [s];  đánh dấu s đã thăm',
  '  while Q ≠ ∅ và chưa thăm t:',
  '    u ← lấy đỉnh đầu của Q',
  '    với mỗi cung (u,v) có cf(u,v) > 0:',
  '      nếu v chưa thăm: trước[v] ← u; thêm v vào Q',
  '  nếu t chưa được thăm: dừng lặp',
  '  Δ ← min cf(u,v) trên đường tăng luồng P',
  '  trên P: f tăng Δ (cung ngược: f giảm Δ)',
  'trả về |f|',
];

interface Arc {
  edge: GEdge;
  back: boolean;
  from: string;
  to: string;
}

const keyOf = (a: Arc) => `${a.edge.id}${a.back ? '-' : '+'}`;
const nameOf = (a: Arc) => `(${a.from}→${a.to})`;

export function edmondsKarp(graph: Graph, s: string, t: string): Run {
  const steps: Step[] = [];
  const flow: Record<string, number> = Object.fromEntries(graph.edges.map((e) => [e.id, 0]));
  const residualOf = (a: Arc) => (a.back ? flow[a.edge.id] : norm(a.edge.w - flow[a.edge.id]));

  const arcs = new Map<string, Arc[]>(graph.nodes.map((n) => [n.id, []]));
  for (const edge of graph.edges) {
    arcs.get(edge.u)!.push({ edge, back: false, from: edge.u, to: edge.v });
    arcs.get(edge.v)!.push({ edge, back: true, from: edge.v, to: edge.u });
  }
  for (const list of arcs.values()) list.sort((a, b) => byLabel(a.to, b.to) || Number(a.back) - Number(b.back));

  let total = 0;
  let round = 0;
  let parent = new Map<string, Arc | null>();
  let queue: string[] = [];
  let finished = new Set<string>();
  const history: { path: string; delta: number; total: number }[] = [];

  const panels = (highlight: Set<string> = new Set()): Panel[] => {
    const list: Panel[] = [];
    if (parent.size > 0) {
      list.push({
        kind: 'chips',
        title: 'Hàng đợi Q của BFS',
        items: queue.map((label, i) => ({ label, tone: i === 0 ? 'active' : undefined })),
        empty: 'rỗng',
      });
    }
    list.push({
      kind: 'table',
      title: 'Các đường tăng luồng đã tìm',
      columns: ['Lần', 'Đường P', 'Δ', '|f|'],
      rows: history.map((h, i) => ({ cells: [String(i + 1), h.path, fmt(h.delta), fmt(h.total)] })),
      note: history.length ? undefined : 'Chưa có đường nào.',
    });
    list.push({
      kind: 'table',
      title: 'Luồng và khả năng thặng dư',
      columns: ['Cung', 'f / c', 'cf thuận', 'cf ngược'],
      rows: graph.edges.map((e) => ({
        cells: [`${e.u}→${e.v}`, `${fmt(flow[e.id])} / ${fmt(e.w)}`, fmt(e.w - flow[e.id]), fmt(flow[e.id])],
        tone: highlight.has(e.id) ? 'active' : undefined,
      })),
    });
    return list;
  };

  const push = (
    step: Pick<Step, 'title' | 'text' | 'lines'> & Partial<Step>,
    opts: { current?: string; scan?: Arc; path?: Arc[] } = {},
  ) => {
    const nodes: Record<string, NodeState> = {};
    const edges: Record<string, EdgeState> = {};
    const residual: Record<string, EdgeState> = {};
    const mark = (a: Arc, state: 'seen' | 'scan' | 'path') => {
      edges[a.edge.id] = a.back ? `${state}Back` : state;
      residual[keyOf(a)] = state;
    };
    if (opts.path) {
      for (const n of graph.nodes) nodes[n.id] = 'idle';
      nodes[s] = 'path';
      for (const a of opts.path) {
        nodes[a.to] = 'path';
        mark(a, 'path');
      }
    } else {
      for (const [id, arc] of parent) {
        nodes[id] = finished.has(id) ? 'done' : 'seen';
        if (arc) mark(arc, 'seen');
      }
      if (opts.current) nodes[opts.current] = 'current';
      if (opts.scan) mark(opts.scan, 'scan');
    }
    const touched = new Set([...(opts.path ?? []), ...(opts.scan ? [opts.scan] : [])].map((a) => a.edge.id));
    steps.push({ nodes, edges, residual, flow: { ...flow }, panels: panels(touched), ...step });
  };

  push({
    title: 'Khởi tạo luồng bằng 0',
    text: [
      `Đặt **f = 0** trên cả ${graph.edges.length} cung. Cần đẩy nhiều luồng nhất có thể từ nguồn **${s}** đến đích **${t}**.`,
      'Lúc này đồ thị thặng dư Gf trùng với đồ thị ban đầu, vì mọi cung còn nguyên khả năng thông qua.',
    ],
    lines: [0],
    major: true,
  });

  for (;;) {
    round += 1;
    parent = new Map([[s, null]]);
    queue = [s];
    finished = new Set();
    push({
      title: `Lần lặp ${round}: tìm đường tăng luồng`,
      text: [`Chạy BFS từ **${s}** trên đồ thị thặng dư. BFS cho đường đi có **ít cung nhất** tới ${t}.`],
      lines: [1, 2],
      major: true,
    });

    while (queue.length && !parent.has(t)) {
      const u = queue.shift()!;
      const out = arcs.get(u)!;
      const open = out.filter((a) => residualOf(a) > 0);
      const full = out.filter((a) => !a.back && residualOf(a) <= 0);
      const text = [
        open.length
          ? `Lấy **${u}** khỏi hàng đợi. Các cung thặng dư đi ra: ${open.map((a) => `${nameOf(a)} còn ${fmt(residualOf(a))}${a.back ? ' (cung ngược)' : ''}`).join(', ')}.`
          : `Lấy **${u}** khỏi hàng đợi. Không có cung thặng dư nào đi ra từ ${u}.`,
      ];
      if (full.length) text.push(`Đã bão hòa, không đi được: ${full.map(nameOf).join(', ')}.`);
      push({ title: `Xét đỉnh ${u}`, text, lines: [3, 4] }, { current: u });

      for (const a of open) {
        const cf = fmt(residualOf(a));
        if (parent.has(a.to)) {
          push(
            {
              title: `Bỏ qua cung ${nameOf(a)}`,
              text: [`Cung còn cf = ${cf}, nhưng đỉnh **${a.to}** đã được thăm nên không xét lại.`],
              lines: [5],
            },
            { current: u, scan: a },
          );
          continue;
        }
        parent.set(a.to, a);
        queue.push(a.to);
        push(
          {
            title: `Thăm đỉnh ${a.to}`,
            text: [
              a.back
                ? `Đi theo **cung ngược** ${nameOf(a)}: cung gốc (${a.edge.u}→${a.edge.v}) đang mang luồng ${cf}, nên có thể trả lại tối đa ${cf} đơn vị.`
                : `Cung ${nameOf(a)} còn cf = ${fmt(a.edge.w)} − ${fmt(flow[a.edge.id])} = **${cf}** > 0.`,
              a.to === t
                ? `Đã tới đích **${t}**, dừng BFS.`
                : `Ghi trước[${a.to}] = ${u} và thêm ${a.to} vào hàng đợi.`,
            ],
            lines: [5, 6],
          },
          { current: u, scan: a },
        );
        if (a.to === t) break;
      }
      finished.add(u);
    }

    if (!parent.has(t)) break;

    const path: Arc[] = [];
    for (let a = parent.get(t); a; a = parent.get(a.from)) path.unshift(a);
    const label = [s, ...path.map((a) => a.to)].join('→');
    const delta = Math.min(...path.map(residualOf));
    push(
      {
        title: `Tìm được đường ${label}`,
        text: [
          `Lần ngược mảng trước[] từ ${t} về ${s}, ta có đường tăng luồng **${label}**.`,
          `Δ = min(${path.map((a) => fmt(residualOf(a))).join(', ')}) = **${fmt(delta)}**.`,
        ],
        lines: [8],
        major: true,
      },
      { path },
    );

    const changes: string[] = [];
    for (const a of path) {
      const before = flow[a.edge.id];
      flow[a.edge.id] = norm(before + (a.back ? -delta : delta));
      changes.push(`f(${a.edge.u},${a.edge.v}): ${fmt(before)} ${a.back ? '−' : '+'} ${fmt(delta)} = **${fmt(flow[a.edge.id])}**`);
    }
    const before = total;
    total = norm(total + delta);
    history.push({ path: label, delta, total });
    push(
      {
        title: `Tăng luồng thêm ${fmt(delta)}`,
        text: [...changes, `Giá trị luồng: ${fmt(before)} + ${fmt(delta)} = **${fmt(total)}**.`],
        lines: [9],
        major: true,
      },
      { path },
    );
  }

  push({
    title: `Không còn đường tới ${t}`,
    text: [
      `BFS chỉ thăm được {${[...parent.keys()].sort(byLabel).join(', ')}} và không tới được **${t}**. Luồng hiện tại đã cực đại.`,
    ],
    lines: [7],
    major: true,
  });

  const side = new Set(parent.keys());
  const cut = graph.edges.filter((e) => side.has(e.u) && !side.has(e.v));
  const others = graph.nodes.filter((n) => !side.has(n.id)).map((n) => n.id);
  const cutEdges: Record<string, EdgeState> = Object.fromEntries(graph.edges.map((e) => [e.id, 'muted']));
  for (const e of cut) cutEdges[e.id] = 'cut';
  parent = new Map();
  push({
    title: `Luồng cực đại bằng ${fmt(total)}`,
    text: [
      `Kiểm chứng bằng lát cắt cực tiểu: S = {${[...side].sort(byLabel).join(', ')}} (xanh lá), T = {${others.sort(byLabel).join(', ')}} (xanh dương).`,
      cut.length
        ? `Khả năng thông qua của lát cắt: ${cut.map((e) => `c(${e.u},${e.v}) = ${fmt(e.w)}`).join(', ')}. Tổng bằng **${fmt(cut.reduce((x, e) => x + e.w, 0))}**, đúng bằng giá trị luồng.`
        : `Không có cung nào đi từ S sang T, nên luồng cực đại bằng **0**.`,
    ],
    lines: [10],
    major: true,
    nodes: Object.fromEntries(graph.nodes.map((n) => [n.id, side.has(n.id) ? 'sideS' : 'sideT'])),
    edges: cutEdges,
    residual: {},
    panels: panels(new Set(cut.map((e) => e.id))),
    result: { label: 'Luồng cực đại', value: fmt(total), ok: true },
  });

  return { name: 'Edmonds-Karp', complexity: 'O(V·E²)', pseudocode: PSEUDOCODE, steps };
}

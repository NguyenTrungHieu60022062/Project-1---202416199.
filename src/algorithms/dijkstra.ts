import type { EdgeState, GEdge, Graph, NodeState, Panel, Run, Step, TableRow } from '../types';
import { byLabel, fmt, norm } from './util';

const PSEUDOCODE = [
  'd[v] ← ∞ với mọi v;  d[s] ← 0;  Q ← {s}',
  'while Q ≠ ∅:',
  '  u ← đỉnh có d nhỏ nhất trong Q;  chốt u',
  '  nếu u = t: dừng',
  '  với mỗi cung (u,v) mà v chưa chốt:',
  '    nếu d[u] + w(u,v) < d[v]:',
  '      d[v] ← d[u] + w(u,v);  trước[v] ← u',
  '      thêm (hoặc cập nhật) v trong Q',
  'lần ngược trước[] từ t về s để lấy đường đi',
];

export function dijkstra(graph: Graph, s: string, t: string): Run {
  const steps: Step[] = [];
  const labels = graph.nodes.map((n) => n.id).sort(byLabel);
  const dist = new Map<string, number>(labels.map((v) => [v, Infinity]));
  const via = new Map<string, GEdge>();
  const fixed = new Set<string>();
  const queue = new Set<string>();
  const out = new Map<string, GEdge[]>(labels.map((v) => [v, []]));
  for (const e of graph.edges) out.get(e.u)!.push(e);
  for (const list of out.values()) list.sort((a, b) => byLabel(a.v, b.v) || a.w - b.w);

  /** Bảng lặp như khi giải tay: mỗi hàng là một lần chốt đỉnh. */
  const iterations: TableRow[] = [];
  const snapshot = (name: string, u?: string): TableRow => ({
    cells: [
      name,
      u ?? '–',
      ...labels.map((v) => {
        if (v === u) return `${fmt(dist.get(v)!)} ★`;
        if (fixed.has(v)) return '–';
        const from = via.get(v);
        return from ? `${fmt(dist.get(v)!)}, ${from.u}` : fmt(dist.get(v)!);
      }),
    ],
  });

  const ordered = () => [...queue].sort((a, b) => dist.get(a)! - dist.get(b)! || byLabel(a, b));

  const panels = (active?: string): Panel[] => [
    {
      kind: 'chips',
      title: 'Hàng đợi ưu tiên Q (đỉnh : d)',
      items: ordered().map((v, i) => ({ label: `${v} : ${fmt(dist.get(v)!)}`, tone: i === 0 ? 'active' : undefined })),
      empty: 'rỗng',
    },
    {
      kind: 'table',
      title: 'Khoảng cách hiện tại',
      columns: ['Đỉnh', 'd', 'Trước', 'Trạng thái'],
      rows: labels.map((v) => ({
        cells: [
          v,
          fmt(dist.get(v)!),
          via.get(v)?.u ?? '–',
          fixed.has(v) ? 'đã chốt' : queue.has(v) ? 'trong Q' : 'chưa tới',
        ],
        tone: v === active ? 'active' : fixed.has(v) ? 'done' : undefined,
      })),
    },
    {
      kind: 'table',
      title: 'Bảng lặp (d, đỉnh trước; ★ là đỉnh được chốt)',
      columns: ['Lần', 'Chốt', ...labels],
      rows: iterations.map((r, i) => ({ ...r, tone: i === iterations.length - 1 ? 'active' : undefined })),
    },
  ];

  const push = (
    step: Pick<Step, 'title' | 'text' | 'lines'> & Partial<Step>,
    opts: { current?: string; scan?: GEdge; rejected?: boolean; active?: string } = {},
  ) => {
    const nodes: Record<string, NodeState> = {};
    for (const v of labels) nodes[v] = fixed.has(v) ? 'done' : queue.has(v) ? 'seen' : 'idle';
    if (opts.current) nodes[opts.current] = 'current';
    const edges: Record<string, EdgeState> = {};
    for (const e of via.values()) edges[e.id] = 'seen';
    if (opts.scan) edges[opts.scan.id] = opts.rejected ? 'reject' : 'scan';
    steps.push({
      nodes,
      edges,
      badges: Object.fromEntries(labels.map((v) => [v, fmt(dist.get(v)!)])),
      panels: panels(opts.active ?? opts.current),
      ...step,
    });
  };

  dist.set(s, 0);
  queue.add(s);
  iterations.push(snapshot('0'));
  push({
    title: 'Khởi tạo khoảng cách',
    text: [
      `Đặt **d[${s}] = 0**, các đỉnh còn lại d = ∞. Đưa ${s} vào hàng đợi ưu tiên.`,
      `Mục tiêu là đường đi ngắn nhất từ **${s}** đến **${t}**.`,
    ],
    lines: [0],
    major: true,
  });

  let round = 0;
  while (queue.size) {
    round += 1;
    const [u] = ordered();
    const rest = ordered().slice(1);
    queue.delete(u);
    fixed.add(u);
    iterations.push(snapshot(String(round), u));
    const du = dist.get(u)!;
    push(
      {
        title: `Lần ${round}: chốt đỉnh ${u}`,
        text: [
          rest.length
            ? `**${u}** có d nhỏ nhất trong Q: ${[u, ...rest].map((v) => `d[${v}] = ${fmt(dist.get(v)!)}`).join(', ')}.`
            : `**${u}** là đỉnh duy nhất trong Q, với d[${u}] = ${fmt(du)}.`,
          `Vì trọng số không âm, d[${u}] = **${fmt(du)}** không thể giảm thêm nên được chốt.`,
        ],
        lines: [1, 2],
        major: true,
      },
      { current: u },
    );

    if (u === t) {
      push(
        { title: `Đã chốt đích ${t}`, text: [`u = t, nên dừng sớm mà không cần xét các đỉnh còn lại.`], lines: [3] },
        { current: u },
      );
      break;
    }

    const list = out.get(u)!;
    if (!list.length) {
      push({ title: `${u} không có cung đi ra`, text: ['Không có gì để cập nhật, chuyển sang đỉnh tiếp theo.'], lines: [4] }, { current: u });
    }
    for (const e of list) {
      if (fixed.has(e.v)) {
        push(
          { title: `Bỏ qua cung (${u}→${e.v})`, text: [`Đỉnh **${e.v}** đã chốt với d = ${fmt(dist.get(e.v)!)}.`], lines: [4] },
          { current: u, scan: e, rejected: true },
        );
        continue;
      }
      const old = dist.get(e.v)!;
      const next = norm(du + e.w);
      const sum = `d[${u}] + w(${u},${e.v}) = ${fmt(du)} + ${fmt(e.w)} = **${fmt(next)}**`;
      if (next < old) {
        dist.set(e.v, next);
        via.set(e.v, e);
        queue.add(e.v);
        push(
          {
            title: `Cập nhật d[${e.v}] = ${fmt(next)}`,
            text: [`${sum}, nhỏ hơn d[${e.v}] = ${fmt(old)}.`, `Ghi d[${e.v}] = ${fmt(next)} và trước[${e.v}] = ${u}.`],
            lines: [4, 5, 6, 7],
          },
          { current: u, scan: e, active: e.v },
        );
      } else {
        push(
          {
            title: `Giữ nguyên d[${e.v}] = ${fmt(old)}`,
            text: [`${sum}, không nhỏ hơn d[${e.v}] = ${fmt(old)}. Đường qua ${u} không tốt hơn.`],
            lines: [4, 5],
          },
          { current: u, scan: e, rejected: true, active: e.v },
        );
      }
    }
  }

  const nodes: Record<string, NodeState> = Object.fromEntries(labels.map((v) => [v, 'idle']));
  const edges: Record<string, EdgeState> = Object.fromEntries(graph.edges.map((e) => [e.id, 'muted']));
  if (!fixed.has(t)) {
    for (const v of fixed) nodes[v] = 'done';
    push({
      title: `Không có đường từ ${s} đến ${t}`,
      text: [`Hàng đợi đã rỗng mà d[${t}] vẫn bằng ∞. Từ ${s} chỉ đi được tới {${[...fixed].sort(byLabel).join(', ')}}.`],
      lines: [1],
      major: true,
      nodes,
      result: { label: 'Đường đi ngắn nhất', value: 'không tồn tại', ok: false },
    });
  } else {
    const path: GEdge[] = [];
    for (let v = t; v !== s; v = path[0].u) path.unshift(via.get(v)!);
    nodes[s] = 'path';
    for (const e of path) {
      nodes[e.v] = 'path';
      edges[e.id] = 'path';
    }
    const label = [s, ...path.map((e) => e.v)].join(' → ');
    push({
      title: `Đường đi ngắn nhất dài ${fmt(dist.get(t)!)}`,
      text: [
        `Lần ngược mảng trước[] từ ${t} về ${s}, ta có **${label}**.`,
        `Độ dài: ${path.map((e) => fmt(e.w)).join(' + ')} = **${fmt(dist.get(t)!)}**.`,
      ],
      lines: [8],
      major: true,
      nodes,
      edges,
      result: { label: `Đường đi ${label}`, value: fmt(dist.get(t)!), ok: true },
    });
  }

  return { name: 'Dijkstra', complexity: 'O((V+E)·log V)', pseudocode: PSEUDOCODE, steps };
}

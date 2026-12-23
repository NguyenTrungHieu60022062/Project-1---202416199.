import type { EdgeState, GEdge, Graph, NodeState, Panel, Run, Step } from '../types';
import { byLabel, fmt, norm } from './util';

const edgeName = (e: GEdge) => `${e.u}–${e.v}`;
const byWeight = (a: GEdge, b: GEdge) => a.w - b.w || byLabel(a.u, b.u) || byLabel(a.v, b.v);
const setName = (members: string[]) => `{${[...members].sort(byLabel).join(', ')}}`;

function finalStep(graph: Graph, tree: GEdge[], line: number, panels: Panel[]): Step {
  const total = norm(tree.reduce((x, e) => x + e.w, 0));
  const chosen = new Set(tree.map((e) => e.id));
  return {
    title: `Cây khung nhỏ nhất có trọng số ${fmt(total)}`,
    text: tree.length
      ? [
          `Đã nối đủ ${graph.nodes.length} đỉnh bằng ${tree.length} cạnh: **${tree.map(edgeName).join(', ')}**.`,
          `Tổng trọng số: ${tree.map((e) => (e.w < 0 ? `(${fmt(e.w)})` : fmt(e.w))).join(' + ')} = **${fmt(total)}**.`,
        ]
      : ['Đồ thị chỉ có một đỉnh, cây khung không cần cạnh nào.'],
    lines: [line],
    major: true,
    nodes: Object.fromEntries(graph.nodes.map((n) => [n.id, 'path'])),
    edges: Object.fromEntries(graph.edges.map((e) => [e.id, chosen.has(e.id) ? 'path' : 'muted'])),
    panels,
    result: { label: 'Trọng số cây khung nhỏ nhất', value: fmt(total), ok: true },
  };
}

const KRUSKAL = [
  'sắp xếp các cạnh theo trọng số tăng dần',
  'T ← ∅;  mỗi đỉnh là một tập riêng',
  'với mỗi cạnh (u,v) theo thứ tự đã sắp:',
  '  nếu tập(u) ≠ tập(v):',
  '    T ← T ∪ {(u,v)};  hợp nhất hai tập',
  '  ngược lại: bỏ cạnh vì tạo chu trình',
  '  nếu |T| = |V| − 1: dừng',
  'trả về T',
];

export function kruskal(graph: Graph): Run {
  const steps: Step[] = [];
  const sorted = [...graph.edges].sort(byWeight);
  const setOf = new Map<string, string[]>(graph.nodes.map((n) => [n.id, [n.id]]));
  /** Màu của từng tập có từ hai đỉnh trở lên; tập lớn hơn giữ màu khi hợp nhất. */
  const color = new Map<string[], number>();
  let nextColor = 0;
  const tree: GEdge[] = [];
  const state = new Map<string, 'path' | 'reject'>();

  const panels = (active?: GEdge): Panel[] => [
    {
      kind: 'chips',
      title: 'Các tập đỉnh',
      items: [...new Set(setOf.values())]
        .sort((a, b) => byLabel([...a].sort(byLabel)[0], [...b].sort(byLabel)[0]))
        .map((set) => ({ label: setName(set), group: color.get(set) })),
      empty: '',
    },
    {
      kind: 'table',
      title: 'Danh sách cạnh đã sắp xếp',
      columns: ['#', 'Cạnh', 'w', 'Kết quả'],
      rows: sorted.map((e, i) => {
        const st = state.get(e.id);
        return {
          cells: [String(i + 1), edgeName(e), fmt(e.w), st === 'path' ? 'chọn' : st === 'reject' ? 'loại' : e === active ? 'đang xét' : ''],
          tone: e === active ? 'active' : st === 'path' ? 'done' : st === 'reject' ? 'reject' : undefined,
        };
      }),
      note: `Đã chọn ${tree.length}/${graph.nodes.length - 1} cạnh, tổng ${fmt(tree.reduce((x, e) => x + e.w, 0))}.`,
    },
  ];

  const push = (step: Pick<Step, 'title' | 'text' | 'lines'> & Partial<Step>, scan?: GEdge) => {
    const nodes: Record<string, NodeState> = {};
    const groups: Record<string, number> = {};
    for (const n of graph.nodes) {
      nodes[n.id] = 'idle';
      const c = color.get(setOf.get(n.id)!);
      if (c !== undefined) groups[n.id] = c;
    }
    const edges: Record<string, EdgeState> = Object.fromEntries(state);
    if (scan) {
      nodes[scan.u] = nodes[scan.v] = 'current';
      if (!state.has(scan.id)) edges[scan.id] = 'scan';
    }
    steps.push({ nodes, groups, edges, panels: panels(scan), ...step });
  };

  push({
    title: 'Sắp xếp các cạnh',
    text: [
      `Sắp ${sorted.length} cạnh theo trọng số tăng dần. Cạnh bằng nhau xếp theo tên đỉnh.`,
      `Ban đầu mỗi đỉnh là một tập riêng. Cần chọn **${graph.nodes.length - 1} cạnh** để nối cả ${graph.nodes.length} đỉnh.`,
    ],
    lines: [0, 1],
    major: true,
  });

  for (const e of sorted) {
    if (tree.length === graph.nodes.length - 1) break;
    const a = setOf.get(e.u)!;
    const b = setOf.get(e.v)!;
    push(
      {
        title: `Xét cạnh ${edgeName(e)}, trọng số ${fmt(e.w)}`,
        text: [
          a === b
            ? `**${e.u}** và **${e.v}** cùng thuộc tập ${setName(a)}.`
            : `**${e.u}** thuộc ${setName(a)}, còn **${e.v}** thuộc ${setName(b)}.`,
        ],
        lines: [2, 3],
        major: true,
      },
      e,
    );
    if (a === b) {
      state.set(e.id, 'reject');
      push(
        { title: `Loại cạnh ${edgeName(e)}`, text: [`Giữa ${e.u} và ${e.v} đã có đường nối trong T, thêm cạnh này sẽ **tạo chu trình**.`], lines: [5] },
        e,
      );
      continue;
    }
    const [big, small] = a.length >= b.length ? [a, b] : [b, a];
    const c = color.get(big) ?? color.get(small) ?? nextColor++;
    const text = `Hai đầu ở hai tập khác nhau nên không tạo chu trình. Hợp nhất ${setName(a)} và ${setName(b)}.`;
    big.push(...small);
    for (const v of small) setOf.set(v, big);
    color.delete(small);
    color.set(big, c);
    tree.push(e);
    state.set(e.id, 'path');
    push(
      {
        title: `Chọn cạnh ${edgeName(e)}`,
        text: [text, `T có ${tree.length}/${graph.nodes.length - 1} cạnh, tổng trọng số **${fmt(tree.reduce((x, k) => x + k.w, 0))}**.`],
        lines: [4, 6],
      },
      e,
    );
  }

  steps.push(finalStep(graph, tree, 7, panels()));
  return { name: 'Kruskal', complexity: 'O(E·log E)', pseudocode: KRUSKAL, steps };
}

const PRIM = [
  'S ← {r};  T ← ∅',
  'while S ≠ V:',
  '  xét các cạnh nối S với V∖S',
  '  (u,v) ← cạnh có trọng số nhỏ nhất, u ∈ S, v ∉ S',
  '  T ← T ∪ {(u,v)};  S ← S ∪ {v}',
  'trả về T',
];

export function prim(graph: Graph, root: string): Run {
  const steps: Step[] = [];
  const inS = new Set([root]);
  const tree: GEdge[] = [];
  const total = () => fmt(tree.reduce((x, e) => x + e.w, 0));
  const crossing = () => graph.edges.filter((e) => inS.has(e.u) !== inS.has(e.v)).sort(byWeight);

  const panels = (best?: GEdge): Panel[] => [
    { kind: 'chips', title: 'Tập S (đã vào cây)', items: [...inS].map((label) => ({ label, tone: 'done' })), empty: '' },
    {
      kind: 'table',
      title: 'Cạnh ứng viên nối S với V∖S',
      columns: ['Cạnh', 'w', ''],
      rows: crossing().map((e) => ({ cells: [edgeName(e), fmt(e.w), e === best ? 'nhỏ nhất' : ''], tone: e === best ? 'active' : undefined })),
      note: inS.size === graph.nodes.length ? 'Không còn cạnh nào, S đã chứa mọi đỉnh.' : undefined,
    },
    {
      kind: 'table',
      title: 'Cây T',
      columns: ['Lần', 'Cạnh', 'w'],
      rows: tree.map((e, i) => ({ cells: [String(i + 1), edgeName(e), fmt(e.w)], tone: 'done' })),
      note: `Đã chọn ${tree.length}/${graph.nodes.length - 1} cạnh, tổng ${total()}.`,
    },
  ];

  const push = (
    step: Pick<Step, 'title' | 'text' | 'lines'> & Partial<Step>,
    opts: { candidates?: boolean; best?: GEdge; current?: string } = {},
  ) => {
    const nodes: Record<string, NodeState> = {};
    for (const n of graph.nodes) nodes[n.id] = inS.has(n.id) ? 'done' : 'idle';
    if (opts.current) nodes[opts.current] = 'current';
    const edges: Record<string, EdgeState> = {};
    if (opts.candidates) for (const e of crossing()) edges[e.id] = 'candidate';
    for (const e of tree) edges[e.id] = 'path';
    if (opts.best) edges[opts.best.id] = inS.has(opts.best.v) ? 'scanBack' : 'scan';
    steps.push({ nodes, edges, panels: panels(opts.best), ...step });
  };

  push({
    title: `Bắt đầu từ đỉnh ${root}`,
    text: [
      `Đặt S = {${root}}. Mỗi lần lặp thêm một đỉnh vào S bằng cạnh rẻ nhất.`,
      `Cần **${graph.nodes.length - 1} cạnh** để nối cả ${graph.nodes.length} đỉnh.`,
    ],
    lines: [0],
    major: true,
  });

  while (inS.size < graph.nodes.length) {
    const list = crossing();
    const best = list[0];
    const v = inS.has(best.u) ? best.v : best.u;
    push(
      {
        title: `Lần ${tree.length + 1}: xét các cạnh ra khỏi S`,
        text: [`S = {${[...inS].join(', ')}}. Có ${list.length} cạnh ứng viên: ${list.map((e) => `${edgeName(e)} (${fmt(e.w)})`).join(', ')}.`],
        lines: [1, 2],
        major: true,
      },
      { candidates: true },
    );
    const ties = list.filter((e) => e.w === best.w).length;
    push(
      {
        title: `Cạnh nhỏ nhất là ${edgeName(best)}`,
        text: [
          `Trọng số nhỏ nhất là **${fmt(best.w)}**, dẫn tới đỉnh mới **${v}**.${ties > 1 ? ` Có ${ties} cạnh bằng nhau, chọn theo thứ tự tên đỉnh.` : ''}`,
        ],
        lines: [3],
      },
      { candidates: true, best },
    );
    tree.push(best);
    inS.add(v);
    push(
      {
        title: `Thêm ${v} vào cây`,
        text: [`Chọn cạnh **${edgeName(best)}** và đưa ${v} vào S. Tổng trọng số hiện tại là **${total()}**.`],
        lines: [4],
      },
      { current: v },
    );
  }

  steps.push(finalStep(graph, tree, 5, panels()));
  return { name: 'Prim', complexity: 'O(V·E), hoặc O(E·log V) nếu dùng heap', pseudocode: PRIM, steps };
}

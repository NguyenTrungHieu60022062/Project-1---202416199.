import type { GEdge, Graph, Instance } from './types';

export const emptyInstance = (): Instance => ({ graph: { nodes: [], edges: [] }, s: '', t: '' });

export const nextNodeId = (graph: Graph): string => {
  const used = new Set(graph.nodes.map((n) => n.id));
  let i = 1;
  while (used.has(String(i))) i++;
  return String(i);
};

const nextEdgeId = (graph: Graph): string => {
  const used = new Set(graph.edges.map((e) => e.id));
  let i = graph.edges.length + 1;
  while (used.has(`e${i}`)) i++;
  return `e${i}`;
};

/** Thêm đỉnh vào chỗ trống gần các đỉnh hiện có nhất. */
export function withNode(graph: Graph, id: string, at?: { x: number; y: number }): Graph {
  if (graph.nodes.some((n) => n.id === id)) return graph;
  let spot = at;
  if (!spot) {
    const n = graph.nodes.length || 1;
    const cx = graph.nodes.reduce((x, k) => x + k.x, 0) / n;
    const cy = graph.nodes.reduce((x, k) => x + k.y, 0) / n;
    for (let r = 0; !spot; r += 40) {
      for (let a = 0; a < 12 && !spot; a++) {
        const p = { x: Math.round(cx + r * Math.cos((a * Math.PI) / 6)), y: Math.round(cy + r * Math.sin((a * Math.PI) / 6)) };
        if (graph.nodes.every((k) => Math.hypot(k.x - p.x, k.y - p.y) > 120)) spot = p;
      }
    }
  }
  return { ...graph, nodes: [...graph.nodes, { id, ...spot }] };
}

export function withEdge(graph: Graph, u: string, v: string, w: number): { graph: Graph; id: string } {
  const id = nextEdgeId(graph);
  const base = withNode(withNode(graph, u), v);
  return { graph: { ...base, edges: [...base.edges, { id, u, v, w }] }, id };
}

export function updateEdge(graph: Graph, edge: GEdge): Graph {
  const base = withNode(withNode(graph, edge.u), edge.v);
  return { ...base, edges: base.edges.map((e) => (e.id === edge.id ? edge : e)) };
}

export const removeEdge = (graph: Graph, id: string): Graph => ({ ...graph, edges: graph.edges.filter((e) => e.id !== id) });

export function removeNode(inst: Instance, id: string): Instance {
  return {
    graph: {
      nodes: inst.graph.nodes.filter((n) => n.id !== id),
      edges: inst.graph.edges.filter((e) => e.u !== id && e.v !== id),
    },
    s: inst.s === id ? '' : inst.s,
    t: inst.t === id ? '' : inst.t,
  };
}

export function renameNode(inst: Instance, from: string, to: string): Instance {
  const map = (x: string) => (x === from ? to : x);
  return {
    graph: {
      nodes: inst.graph.nodes.map((n) => ({ ...n, id: map(n.id) })),
      edges: inst.graph.edges.map((e) => ({ ...e, u: map(e.u), v: map(e.v) })),
    },
    s: map(inst.s),
    t: map(inst.t),
  };
}

import { NODE_R } from './layout';
import type { GEdge, GNode } from './types';
import { byLabel } from './algorithms/util';

export interface EdgeShape {
  /** Đường vẽ theo chiều u → v, đã cắt tại mép đỉnh. */
  d: string;
  reverse: string;
  arrow: string;
  label: { x: number; y: number };
  /** Vài điểm trên đường, dùng để tránh đặt nhãn đè lên. */
  points: P[];
}

type P = { x: number; y: number };

const lerp = (a: P, b: P, k: number): P => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
const at = (a: P, c: P, b: P, k: number) => lerp(lerp(a, c, k), lerp(c, b, k), k);
const gap = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);
const r1 = (x: number) => Math.round(x * 10) / 10;
const xy = (p: P) => `${r1(p.x)},${r1(p.y)}`;

export function edgeShapes(nodes: GNode[], edges: Pick<GEdge, 'id' | 'u' | 'v'>[], directed: boolean): Map<string, EdgeShape> {
  const pos = new Map(nodes.map((n) => [n.id, n]));
  const groups = new Map<string, string[]>();
  const pairOf = (e: Pick<GEdge, 'u' | 'v'>) => [e.u, e.v].sort(byLabel);
  for (const e of edges) {
    const key = pairOf(e).join(' ');
    groups.set(key, [...(groups.get(key) ?? []), e.id]);
  }

  const shapes = new Map<string, EdgeShape>();
  for (const e of edges) {
    const u = pos.get(e.u)!;
    const v = pos.get(e.v)!;
    const [first, second] = pairOf(e).map((id) => pos.get(id)!);
    const length = gap(first, second) || 1;
    const normal = { x: -(second.y - first.y) / length, y: (second.x - first.x) / length };
    const lane = groups.get(pairOf(e).join(' '))!;
    let bend = (lane.indexOf(e.id) - (lane.length - 1) / 2) * 44;
    if (lane.length === 1) {
      // Uốn cạnh vòng qua đỉnh nằm chắn giữa đường.
      for (const n of nodes) {
        if (n.id === e.u || n.id === e.v) continue;
        const rx = n.x - first.x;
        const ry = n.y - first.y;
        const along = (rx * (second.x - first.x) + ry * (second.y - first.y)) / (length * length);
        const off = rx * normal.x + ry * normal.y;
        if (along > 0.05 && along < 0.95 && Math.abs(off) < NODE_R + 6) {
          bend = off > 0 ? off - NODE_R - 26 : off + NODE_R + 26;
          break;
        }
      }
    }
    const mid = lerp(first, second, 0.5);
    const c = { x: mid.x + normal.x * bend * 2, y: mid.y + normal.y * bend * 2 };

    let k0 = 0;
    let k1 = 1;
    const endGap = directed ? NODE_R + 12 : NODE_R;
    while (k0 < 0.45 && gap(at(u, c, v, k0), u) < NODE_R) k0 += 0.01;
    while (k1 > 0.55 && gap(at(u, c, v, k1), v) < endGap) k1 -= 0.01;
    const a = at(u, c, v, k0);
    const b = at(u, c, v, k1);
    // Điểm điều khiển của đoạn Bézier bậc hai giữa k0 và k1.
    const q = lerp(lerp(u, c, k0), lerp(c, v, k0), k1);

    const dir = gap(b, v) ? { x: (v.x - b.x) / gap(b, v), y: (v.y - b.y) / gap(b, v) } : { x: 1, y: 0 };
    const tip = { x: v.x - dir.x * (NODE_R + 1), y: v.y - dir.y * (NODE_R + 1) };
    const base = { x: tip.x - dir.x * 13, y: tip.y - dir.y * 13 };
    const arrow = [tip, { x: base.x - dir.y * 6.5, y: base.y + dir.x * 6.5 }, { x: base.x + dir.y * 6.5, y: base.y - dir.x * 6.5 }].map(xy).join(' ');
    shapes.set(e.id, {
      d: `M${xy(a)} Q${xy(q)} ${xy(b)}`,
      reverse: `M${xy(b)} Q${xy(q)} ${xy(a)}`,
      arrow,
      label: at(a, q, b, 0.5),
      points: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].map((k) => at(a, q, b, k)),
    });
  }

  // Đặt nhãn ở vị trí thoáng nhất dọc theo cạnh.
  const placed: P[] = [];
  for (const e of edges) {
    const shape = shapes.get(e.id)!;
    let best = -Infinity;
    for (const i of [4, 3, 5, 2, 6]) {
      const p = shape.points[i];
      let room = 60;
      for (const o of placed) room = Math.min(room, gap(p, o));
      for (const n of nodes) room = Math.min(room, gap(p, n) - NODE_R + 6);
      for (const [id, other] of shapes) if (id !== e.id) for (const o of other.points) room = Math.min(room, gap(p, o) * 1.4);
      const score = room - Math.abs(i - 4) * 4;
      if (score > best) {
        best = score;
        shape.label = p;
      }
    }
    placed.push(shape.label);
  }
  return shapes;
}

/** Hướng thoáng nhất quanh đỉnh để đặt nhãn phụ. */
export function badgePosition(node: GNode, nodes: Map<string, GNode>, edges: Pick<GEdge, 'u' | 'v'>[]): P {
  const angles = edges
    .filter((e) => e.u === node.id || e.v === node.id)
    .map((e) => nodes.get(e.u === node.id ? e.v : e.u)!)
    .map((n) => Math.atan2(n.y - node.y, n.x - node.x));
  let best = -Math.PI / 2;
  let bestRoom = -1;
  for (let i = 0; i < 16; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 8;
    let room = Math.PI;
    for (const a of angles) {
      const d = Math.abs(((angle - a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
      room = Math.min(room, d);
    }
    if (room > bestRoom + 0.15) {
      bestRoom = room;
      best = angle;
    }
  }
  return { x: node.x + Math.cos(best) * (NODE_R + 26), y: node.y + Math.sin(best) * (NODE_R + 18) };
}

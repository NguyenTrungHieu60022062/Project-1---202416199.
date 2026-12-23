import type { GEdge, GNode } from './types';

export const NODE_R = 24;

/** Bộ sinh số ngẫu nhiên có hạt giống, để cùng dữ liệu luôn cho cùng hình vẽ. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

type P = { x: number; y: number };

const segmentDistance = (p: P, a: P, b: P) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy);
};
const side = (a: P, b: P, c: P) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/** Lớp theo số cung từ s, dùng để đặt nguồn bên trái và đích bên phải. */
function layers(ids: string[], edges: GEdge[], s: string, t: string): number[] | null {
  const level = new Map([[s, 0]]);
  const queue = [s];
  for (let i = 0; i < queue.length; i++) {
    for (const e of edges) {
      if (e.u === queue[i] && !level.has(e.v)) {
        level.set(e.v, level.get(e.u)! + 1);
        queue.push(e.v);
      }
    }
  }
  if (!level.has(s) || queue.length < 2) return null;
  let max = Math.max(...level.values());
  const others = [...level].filter(([id]) => id !== t).map(([, l]) => l);
  if (level.has(t)) {
    max = Math.max(max, Math.max(...others) + (others.length > 2 ? 1 : 0));
    level.set(t, max);
  }
  return ids.map((id) => level.get(id) ?? max / 2);
}

/** Xoay hình cho nằm ngang: theo hướng s → t nếu có, ngược lại theo trục dài nhất. */
function makeHorizontal(p: P[], from: number, to: number): void {
  const n = p.length;
  const cx = p.reduce((x, k) => x + k.x, 0) / n;
  const cy = p.reduce((x, k) => x + k.y, 0) / n;
  let angle: number;
  if (from >= 0 && to >= 0) angle = Math.atan2(p[to].y - p[from].y, p[to].x - p[from].x);
  else {
    let xx = 0;
    let yy = 0;
    let xy = 0;
    for (const k of p) {
      xx += (k.x - cx) ** 2;
      yy += (k.y - cy) ** 2;
      xy += (k.x - cx) * (k.y - cy);
    }
    angle = Math.atan2(2 * xy, xx - yy) / 2;
  }
  const c = Math.cos(-angle);
  const s = Math.sin(-angle);
  for (const k of p) {
    const x = k.x - cx;
    const y = k.y - cy;
    k.x = x * c - y * s;
    k.y = x * s + y * c;
  }
}

/**
 * Xếp đỉnh bằng mô hình lực, thử nhiều điểm xuất phát và giữ hình ít cắt nhau nhất.
 * Khi có s và t, trục ngang bám theo số cung tính từ s.
 */
export function autoLayout(ids: string[], edges: GEdge[], opts: { s?: string; t?: string; seed?: number } = {}): GNode[] {
  const n = ids.length;
  if (!n) return [];
  if (n === 1) return [{ id: ids[0], x: 0, y: 0 }];
  const index = new Map(ids.map((id, i) => [id, i]));
  const links = [
    ...new Map(edges.map((e) => [index.get(e.u)!, index.get(e.v)!].sort((a, b) => a - b)).map((p) => [p.join(), p])).values(),
  ];
  const level = opts.s && opts.t && index.has(opts.s) ? layers(ids, edges, opts.s, opts.t) : null;
  const L = 170;
  let best: P[] = [];
  let bestScore = Infinity;

  for (let attempt = 0; attempt < (n > 25 ? 8 : 20); attempt++) {
    const random = rng((opts.seed ?? 1) * 1009 + attempt);
    const spread = L * Math.sqrt(n) * 0.6;
    const p: P[] = ids.map((_, i) => ({
      x: level ? level[i] * L * 1.05 : (random() - 0.5) * 2 * spread,
      y: (random() - 0.5) * 2 * spread,
    }));
    const rounds = 260;
    for (let r = 0; r < rounds; r++) {
      const heat = 26 * (1 - r / rounds) + 0.5;
      const f: P[] = p.map(() => ({ x: 0, y: 0 }));
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          let dx = p[i].x - p[j].x;
          const dy = p[i].y - p[j].y || 0.1 * (i - j);
          if (!dx && !dy) dx = 1;
          const d = Math.hypot(dx, dy);
          const k = (L * L) / (d * d);
          f[i].x += dx * k;
          f[i].y += dy * k;
          f[j].x -= dx * k;
          f[j].y -= dy * k;
        }
      }
      for (const [a, b] of links) {
        const dx = p[b].x - p[a].x;
        const dy = p[b].y - p[a].y;
        const k = Math.hypot(dx, dy) / L;
        f[a].x += dx * k;
        f[a].y += dy * k;
        f[b].x -= dx * k;
        f[b].y -= dy * k;
      }
      for (let i = 0; i < n; i++) {
        // Đẩy đỉnh ra khỏi cạnh không thuộc về nó.
        for (const [a, b] of links) {
          if (a === i || b === i || segmentDistance(p[i], p[a], p[b]) > 60) continue;
          const len = Math.hypot(p[b].x - p[a].x, p[b].y - p[a].y) || 1;
          const sign = side(p[a], p[b], p[i]) >= 0 ? 1 : -1;
          f[i].x += (-(p[b].y - p[a].y) / len) * sign * 90;
          f[i].y += ((p[b].x - p[a].x) / len) * sign * 90;
        }
        if (level) f[i].x += (level[i] * L * 1.05 - p[i].x) * 4;
        f[i].y -= p[i].y * (level ? 0.5 : 0.25);
        const m = Math.hypot(f[i].x, f[i].y) || 1;
        const move = Math.min(m * 0.15, heat);
        p[i].x += (f[i].x / m) * move;
        p[i].y += (f[i].y / m) * move;
      }
    }

    makeHorizontal(p, level ? index.get(opts.s!)! : -1, level ? (index.get(opts.t!) ?? -1) : -1);
    const span = (k: 'x' | 'y') => Math.max(...p.map((q) => q[k])) - Math.min(...p.map((q) => q[k]));
    // Kéo giãn cho cân với khung vẽ rồi thu gọn; phép này không tạo thêm cạnh cắt nhau.
    const stretch = Math.min(2.2, Math.max(1, Math.sqrt(span('x') / (1.3 * Math.max(span('y'), 1)))));
    for (const k of p) {
      k.x /= stretch;
      k.y *= stretch;
    }
    let nearest = Infinity;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) nearest = Math.min(nearest, Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y));
    const shrink = Math.min(1.4, Math.max(0.6, 118 / Math.max(nearest, 1)));
    for (const k of p) {
      k.x *= shrink;
      k.y *= shrink;
    }
    // Hình càng phải thu nhỏ để vừa khung thì càng bị trừ điểm.
    let score = Math.max(1, span('x') / 620, span('y') / 480) * 8 - 8;
    for (let i = 0; i < links.length; i++) {
      const [a, b] = links[i];
      for (let j = i + 1; j < links.length; j++) {
        const [c, d] = links[j];
        if (a === c || a === d || b === c || b === d) continue;
        if (side(p[a], p[b], p[c]) * side(p[a], p[b], p[d]) < 0 && side(p[c], p[d], p[a]) * side(p[c], p[d], p[b]) < 0) score += 1;
      }
      for (let k = 0; k < n; k++) if (k !== a && k !== b && segmentDistance(p[k], p[a], p[b]) < NODE_R + 12) score += 4;
    }
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }

  return ids.map((id, i) => ({ id, x: Math.round(best[i].x), y: Math.round(best[i].y) }));
}

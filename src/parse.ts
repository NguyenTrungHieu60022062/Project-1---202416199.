import { byLabel } from './algorithms/util';
import type { GEdge, Instance, Problem } from './types';
import { MAX_EDGES, MAX_NODES } from './validate';

export interface Parsed {
  nodes: string[];
  edges: GEdge[];
  s: string;
  t: string;
  errors: string[];
  warnings: string[];
}

export const LABEL = /^[\p{L}\p{N}_']{1,4}$/u;

export function parseWeight(raw: string): number | null {
  const text = raw.trim().replace('−', '-').replace(',', '.');
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(text)) return null;
  const x = Number(text);
  return Math.abs(x) <= 1e9 ? Math.round(x * 1e6) / 1e6 : null;
}

const isCount = (x: string) => /^\d+$/.test(x);

/**
 * Đọc dữ liệu dạng văn bản. Dòng ba giá trị là một cạnh `u v w`. Dòng hai số đầu tiên là `n m`,
 * dòng hai giá trị còn lại là `s t`, và dòng một giá trị khai báo một đỉnh.
 */
export function parseText(text: string, problem: Problem): Parsed {
  const errors: string[] = [];
  const warnings: string[] = [];
  const nodes = new Set<string>();
  const edges: GEdge[] = [];
  let header: { n: number; m: number } | null = null;
  let ends: [string, string] | null = null;
  let first = true;
  let edgeLines = 0;

  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/(#|\/\/).*$/, '').replace(/[,;]/g, ' ').trim();
    if (!line) return;
    const at = `Dòng ${i + 1}`;
    const parts = line.split(/\s+/);
    const wasFirst = first;
    first = false;

    if (parts.length === 2 && wasFirst && parts.every(isCount)) {
      header = { n: Number(parts[0]), m: Number(parts[1]) };
      if (header.n > MAX_NODES) errors.push(`${at}: có ${header.n} đỉnh, tối đa là ${MAX_NODES} để hình còn nhìn rõ.`);
      else for (let k = 1; k <= header.n; k++) nodes.add(String(k));
      return;
    }
    const labels = parts.slice(0, 2);
    const bad = labels.find((x) => !LABEL.test(x));
    if (parts.length > 3) {
      errors.push(`${at}: có ${parts.length} giá trị, mỗi cạnh chỉ gồm "u v w".`);
      return;
    }
    if (bad !== undefined) {
      errors.push(`${at}: tên đỉnh "${bad}" không hợp lệ, chỉ dùng 1 đến 4 chữ cái hoặc chữ số.`);
      return;
    }
    if (header && header.n <= MAX_NODES) {
      const outside = labels.find((x) => !nodes.has(x));
      if (outside !== undefined) {
        errors.push(`${at}: đỉnh ${outside} nằm ngoài khoảng 1 đến ${header.n}.`);
        return;
      }
    }
    if (parts.length === 1) {
      nodes.add(parts[0]);
    } else if (parts.length === 2) {
      if (problem === 'mst') errors.push(`${at}: thiếu trọng số, mỗi cạnh cần đủ "u v w".`);
      else if (ends) errors.push(`${at}: thiếu trọng số, hoặc dòng "s t" bị lặp lại.`);
      else {
        ends = [parts[0], parts[1]];
        nodes.add(parts[0]).add(parts[1]);
      }
    } else {
      edgeLines += 1;
      const w = parseWeight(parts[2]);
      if (w === null) {
        errors.push(`${at}: "${parts[2]}" không phải là số hợp lệ.`);
        return;
      }
      nodes.add(parts[0]).add(parts[1]);
      if (parts[0] === parts[1]) {
        warnings.push(`${at}: bỏ qua khuyên tại đỉnh ${parts[0]} vì không ảnh hưởng kết quả.`);
        return;
      }
      edges.push({ id: `e${edges.length + 1}`, u: parts[0], v: parts[1], w });
    }
  });

  const declared = header as { n: number; m: number } | null;
  if (declared && declared.m !== edgeLines && !errors.length) {
    errors.push(`Dòng đầu khai báo ${declared.m} cạnh nhưng dữ liệu có ${edgeLines} cạnh.`);
  }
  if (!declared && nodes.size > MAX_NODES) errors.push(`Có ${nodes.size} đỉnh, tối đa là ${MAX_NODES} để hình còn nhìn rõ.`);
  if (edges.length > MAX_EDGES) errors.push(`Có ${edges.length} cạnh, tối đa là ${MAX_EDGES}.`);

  const list = [...nodes].sort(byLabel);
  const pair = ends as [string, string] | null;
  let s = pair?.[0] ?? '';
  let t = pair?.[1] ?? '';
  if (!pair && list.length) {
    s = nodes.has('s') ? 's' : list[0];
    t = nodes.has('t') ? 't' : list.at(-1)!;
    if (problem !== 'mst' && !errors.length) warnings.push(`Dữ liệu không có dòng "s t", tạm chọn s = ${s}, t = ${t}.`);
  }
  return { nodes: list, edges, s, t, errors, warnings };
}

export function toText({ graph, s, t }: Instance, problem: Problem): string {
  const labels = graph.nodes.map((n) => n.id).sort(byLabel);
  const numbered = labels.every((x, i) => x === String(i + 1));
  const lines: string[] = [];
  if (numbered) lines.push(`${labels.length} ${graph.edges.length}`);
  else {
    const used = new Set(graph.edges.flatMap((e) => [e.u, e.v]));
    lines.push(...labels.filter((x) => !used.has(x)));
  }
  lines.push(...graph.edges.map((e) => `${e.u} ${e.v} ${e.w}`));
  if (problem !== 'mst' && s && t) lines.push(`${s} ${t}`);
  return lines.join('\n');
}

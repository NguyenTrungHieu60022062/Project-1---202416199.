import type { Graph, Instance, Problem } from './types';

export const MAX_NODES = 40;
export const MAX_EDGES = 200;

export function components(graph: Graph): string[][] {
  const adj = new Map<string, string[]>(graph.nodes.map((n) => [n.id, []]));
  for (const e of graph.edges) {
    adj.get(e.u)!.push(e.v);
    adj.get(e.v)!.push(e.u);
  }
  const seen = new Set<string>();
  const result: string[][] = [];
  for (const n of graph.nodes) {
    if (seen.has(n.id)) continue;
    seen.add(n.id);
    const group = [n.id];
    for (let i = 0; i < group.length; i++) {
      for (const v of adj.get(group[i])!) {
        if (!seen.has(v)) {
          seen.add(v);
          group.push(v);
        }
      }
    }
    result.push(group);
  }
  return result;
}

/** Lỗi khiến thuật toán chưa thể chạy; mảng rỗng nghĩa là dữ liệu hợp lệ. */
export function validate(problem: Problem, { graph, s, t }: Instance): string[] {
  if (!graph.nodes.length) return ['Đồ thị chưa có đỉnh nào. Hãy thêm đỉnh, dán dữ liệu hoặc chọn một ví dụ.'];
  const errors: string[] = [];
  const has = (id: string) => graph.nodes.some((n) => n.id === id);

  if (problem === 'mst') {
    const parts = components(graph);
    if (parts.length > 1) {
      errors.push(
        `Đồ thị không liên thông nên không có cây khung. Hiện có ${parts.length} phần rời nhau: ${parts.map((p) => `{${p.join(', ')}}`).join(', ')}.`,
      );
    }
    if (!has(s)) errors.push('Chưa chọn đỉnh bắt đầu.');
    return errors;
  }

  if (!has(s)) errors.push('Chưa chọn đỉnh nguồn s.');
  if (!has(t)) errors.push('Chưa chọn đỉnh đích t.');
  if (has(s) && s === t) errors.push('Đỉnh s và t phải khác nhau.');
  const what = problem === 'flow' ? 'Khả năng thông qua' : 'Trọng số';
  for (const e of graph.edges.filter((k) => k.w < 0)) {
    errors.push(`${what} của cung (${e.u}→${e.v}) là ${e.w}. ${problem === 'path' ? 'Dijkstra chỉ đúng khi trọng số không âm.' : 'Giá trị này không được âm.'}`);
  }
  return errors;
}

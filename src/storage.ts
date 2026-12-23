import type { Instance, MstAlgorithm, Problem } from './types';

const KEY = 'mo-phong-do-thi/2';

interface Saved {
  problem: Problem;
  mst: MstAlgorithm;
  theme: 'light' | 'dark';
  instances: Record<Problem, Instance>;
}

/** Đồ thị đang làm được giữ lại trong trình duyệt; không đọc được thì bắt đầu với khung trống. */
export function load(): Saved | null {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    const ok =
      data &&
      ['flow', 'path', 'mst'].includes(data.problem) &&
      (['flow', 'path', 'mst'] as const).every((p) => {
        const graph = data.instances?.[p]?.graph;
        const ids = new Set(graph?.nodes.map((n) => n.id));
        return graph?.edges.every((e) => ids.has(e.u) && ids.has(e.v) && Number.isFinite(e.w));
      });
    return ok ? data : null;
  } catch {
    return null;
  }
}

export function save(data: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Trình duyệt chặn lưu trữ thì ứng dụng vẫn chạy bình thường.
  }
}

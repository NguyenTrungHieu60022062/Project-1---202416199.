export type Problem = 'flow' | 'path' | 'mst';
export type MstAlgorithm = 'kruskal' | 'prim';

export interface GNode {
  id: string;
  x: number;
  y: number;
}

export interface GEdge {
  id: string;
  u: string;
  v: string;
  /** Khả năng thông qua (luồng) hoặc trọng số. */
  w: number;
}

export interface Graph {
  nodes: GNode[];
  edges: GEdge[];
}

/** Dữ liệu vào của một bài toán. Với cây khung, `s` là đỉnh xuất phát của Prim. */
export interface Instance {
  graph: Graph;
  s: string;
  t: string;
}

export type NodeState = 'idle' | 'seen' | 'current' | 'done' | 'path' | 'sideS' | 'sideT';

/** Hậu tố Back: cung đang được đi ngược chiều (cung ngược của đồ thị thặng dư). */
export type EdgeState =
  | 'idle'
  | 'muted'
  | 'candidate'
  | 'scan'
  | 'scanBack'
  | 'seen'
  | 'seenBack'
  | 'path'
  | 'pathBack'
  | 'reject'
  | 'cut';

export type Tone = 'active' | 'done' | 'reject' | 'muted';

export interface TableRow {
  cells: string[];
  tone?: Tone;
}

export type Panel =
  | { kind: 'table'; title: string; columns: string[]; rows: TableRow[]; note?: string }
  | { kind: 'chips'; title: string; items: { label: string; tone?: Tone; group?: number }[]; empty: string };

export interface Step {
  title: string;
  /** Các đoạn giải thích; **chữ** được in đậm. */
  text: string[];
  /** Các dòng mã giả đang chạy, tính từ 0. */
  lines: number[];
  /** Mốc lớn, dùng cho nút nhảy giai đoạn. */
  major?: boolean;
  nodes: Record<string, NodeState>;
  edges: Record<string, EdgeState>;
  /** Nhãn phụ cạnh đỉnh, ví dụ khoảng cách. */
  badges?: Record<string, string>;
  /** Luồng trên từng cung. */
  flow?: Record<string, number>;
  /** Trạng thái cung thặng dư, khóa là `<id>+` (thuận) hoặc `<id>-` (ngược). */
  residual?: Record<string, EdgeState>;
  /** Nhóm màu của đỉnh (các tập hợp trong Kruskal). */
  groups?: Record<string, number>;
  panels: Panel[];
  result?: { label: string; value: string; ok: boolean };
}

export interface Run {
  name: string;
  complexity: string;
  pseudocode: string[];
  steps: Step[];
}

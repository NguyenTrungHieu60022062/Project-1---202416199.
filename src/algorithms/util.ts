/** Khử sai số dấu phẩy động khi cộng trừ trọng số thập phân. */
export const norm = (x: number): number => Math.round(x * 1e6) / 1e6;

export const fmt = (x: number): string => (Number.isFinite(x) ? String(norm(x)).replace('-', '−') : '∞');

const collator = new Intl.Collator('vi', { numeric: true });
/** So sánh nhãn đỉnh theo thứ tự tự nhiên: 2 đứng trước 10. */
export const byLabel = (a: string, b: string): number => collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);

import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../src/examples';
import { parseText, toText } from '../src/parse';
import { validate } from '../src/validate';

describe('parseText', () => {
  it('đọc dòng s t ở đầu hoặc ở cuối', () => {
    for (const text of ['3 2\n1 3\n1 2 5\n2 3 4', '3 2\n1 2 5\n2 3 4\n1 3']) {
      const p = parseText(text, 'flow');
      expect(p.errors).toEqual([]);
      expect([p.s, p.t, p.nodes.length, p.edges.length]).toEqual(['1', '3', 3, 2]);
    }
  });

  it('đọc tên đỉnh bằng chữ, chú thích, dấu phẩy và số thập phân', () => {
    const p = parseText('# mạng\ns, a, 2.5\na;t;3  // cung cuối\n', 'flow');
    expect(p.errors).toEqual([]);
    expect(p.edges.map((e) => e.w)).toEqual([2.5, 3]);
    expect([p.s, p.t]).toEqual(['s', 't']);
  });

  it('giữ đỉnh cô lập khai báo qua n', () => {
    expect(parseText('4 1\n1 2 3', 'mst').nodes).toEqual(['1', '2', '3', '4']);
  });

  it('báo lỗi kèm số dòng', () => {
    expect(parseText('3 2\n1 2 x\n2 3 1', 'path').errors[0]).toMatch(/^Dòng 2/);
    expect(parseText('3 1\n1 5 2', 'path').errors[0]).toMatch(/ngoài khoảng 1 đến 3/);
    expect(parseText('1 2 3 4', 'path').errors[0]).toMatch(/4 giá trị/);
    expect(parseText('3 5\n1 2 1', 'mst').errors[0]).toMatch(/khai báo 5 cạnh/);
    expect(parseText('100000000 1\n1 2 1', 'mst').errors[0]).toMatch(/tối đa/);
    expect(parseText('1 2 3\n2 3', 'mst').errors[0]).toMatch(/thiếu trọng số/);
  });

  it('bỏ khuyên và có cảnh báo', () => {
    const p = parseText('2 2\n1 1 5\n1 2 3', 'mst');
    expect(p.errors).toEqual([]);
    expect(p.edges).toHaveLength(1);
    expect(p.warnings).toHaveLength(1);
  });

  it('xuất rồi đọc lại cho cùng dữ liệu', () => {
    for (const problem of ['flow', 'path', 'mst'] as const) {
      for (const e of EXAMPLES[problem]) {
        const inst = e.make();
        const p = parseText(toText(inst, problem), problem);
        expect(p.errors).toEqual([]);
        expect(p.edges).toEqual(inst.graph.edges);
        expect(p.nodes).toHaveLength(inst.graph.nodes.length);
        if (problem !== 'mst') expect([p.s, p.t]).toEqual([inst.s, inst.t]);
      }
    }
  });
});

describe('validate', () => {
  it('phát hiện trọng số âm, s trùng t và đồ thị rời nhau', () => {
    const inst = EXAMPLES.path[0].make();
    inst.graph.edges[0].w = -1;
    expect(validate('path', inst)[0]).toMatch(/không âm/);
    expect(validate('mst', inst)).toEqual([]);
    expect(validate('flow', { ...EXAMPLES.flow[0].make(), t: '1' })[0]).toMatch(/khác nhau/);
    const split = { graph: { nodes: ['1', '2'].map((id) => ({ id, x: 0, y: 0 })), edges: [] }, s: '1', t: '' };
    expect(validate('mst', split)[0]).toMatch(/không liên thông/);
  });
});

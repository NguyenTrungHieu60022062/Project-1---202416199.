import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as RPointerEvent } from 'react';
import { fmt, norm } from '../algorithms/util';
import { nextNodeId, removeEdge, removeNode, renameNode, updateEdge, withEdge, withNode } from '../edit';
import { badgePosition, edgeShapes } from '../geometry';
import { NODE_R } from '../layout';
import { LABEL, parseWeight } from '../parse';
import type { EdgeState, Instance, Problem, Step } from '../types';
import { MAX_EDGES, MAX_NODES } from '../validate';
import { Icon } from './Icon';

type Tool = 'move' | 'node' | 'edge';
type Selection = { kind: 'node' | 'edge'; id: string } | null;

interface Props {
  problem: Problem;
  usesStart: boolean;
  instance: Instance;
  step: Step | null;
  stepKey: string;
  /** Đổi giá trị thì khung nhìn căn lại toàn bộ đồ thị. */
  fitKey: number;
  hoverEdge: string | null;
  canUndo: boolean;
  onChange: (next: Instance) => void;
  onMove: (id: string, x: number, y: number) => void;
  onUndo: () => void;
  onRelayout: () => void;
}

interface DrawnEdge {
  id: string;
  source: string;
  u: string;
  v: string;
  label: string;
  state: EdgeState;
  flow: number;
  full: boolean;
  back: boolean;
}

const LEGEND: Record<Problem, [string, string][]> = {
  flow: [['scan', 'đang xét'], ['seen', 'cây BFS'], ['path', 'đường tăng luồng'], ['flow', 'đang có luồng'], ['cut', 'lát cắt cực tiểu']],
  path: [['scan', 'đang xét'], ['seen', 'đường tốt nhất tạm thời'], ['reject', 'không cải thiện'], ['path', 'kết quả']],
  mst: [['scan', 'đang xét'], ['candidate', 'ứng viên'], ['path', 'đã chọn'], ['reject', 'bị loại']],
};

const HINTS: Record<Tool, string> = {
  move: 'Kéo đỉnh để di chuyển. Bấm vào đỉnh hoặc cạnh để sửa.',
  node: 'Bấm vào chỗ trống để thêm đỉnh.',
  edge: 'Bấm lần lượt hai đỉnh để nối.',
};

export function GraphCanvas(props: Props) {
  const { problem, usesStart, instance, step, stepKey, fitKey, hoverEdge, onChange } = props;
  const { graph, s, t } = instance;
  const directed = problem !== 'mst';
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const touched = useRef(false);
  const [tool, setTool] = useState<Tool>('move');
  const [selection, setSelection] = useState<Selection>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [residualView, setResidualView] = useState(false);
  const drag = useRef<{ id: string | null; x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);

  const showResidual = problem === 'flow' && residualView && !!step;

  const fit = () => {
    if (!size.w) return;
    if (!graph.nodes.length) {
      touched.current = false;
      setView({ x: 0, y: 0, k: 1 });
      return;
    }
    const xs = graph.nodes.map((n) => n.x);
    const ys = graph.nodes.map((n) => n.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    // Chừa chỗ cho thanh công cụ phía trên và chú giải phía dưới.
    const k = Math.min((size.w - 190) / Math.max(1, x1 - x0), (size.h - 250) / Math.max(1, y1 - y0), 1.4);
    touched.current = false;
    setView({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 - 8 / k, k: Math.max(0.2, k) });
  };

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(fit, [fitKey]);
  useLayoutEffect(() => {
    if (!touched.current) fit();
  }, [size.w, size.h]);

  useEffect(() => {
    setSelection(null);
    setFrom(null);
    setTool(graph.nodes.length ? 'move' : 'node');
  }, [fitKey]);

  const zoom = (factor: number, at?: { x: number; y: number }) => {
    touched.current = true;
    setView((v) => {
      const k = Math.min(3, Math.max(0.2, v.k * factor));
      const p = at ?? { x: size.w / 2, y: size.h / 2 };
      const wx = v.x + (p.x - size.w / 2) / v.k;
      const wy = v.y + (p.y - size.h / 2) / v.k;
      return { k, x: wx - (p.x - size.w / 2) / k, y: wy - (p.y - size.h / 2) / k };
    });
  };

  useEffect(() => {
    const el = box.current!;
    const onWheel = (e: WheelEvent) => {
      if (!(e.target instanceof SVGElement)) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * 0.0015), { x: e.clientX - r.left, y: e.clientY - r.top });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [size.w, size.h]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelection(null);
        setFrom(null);
        setTool('move');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const drawn = useMemo<DrawnEdge[]>(() => {
    const base = { flow: 0, full: false, back: false };
    if (showResidual) {
      return graph.edges.flatMap((e) => {
        const f = step.flow?.[e.id] ?? 0;
        const list: DrawnEdge[] = [];
        const ahead = norm(e.w - f);
        if (ahead > 0) list.push({ ...base, id: `${e.id}+`, source: e.id, u: e.u, v: e.v, label: fmt(ahead), state: step.residual?.[`${e.id}+`] ?? 'idle' });
        if (f > 0) list.push({ ...base, id: `${e.id}-`, source: e.id, u: e.v, v: e.u, label: fmt(f), state: step.residual?.[`${e.id}-`] ?? 'idle', back: true });
        return list;
      });
    }
    return graph.edges.map((e) => {
      const f = step?.flow?.[e.id] ?? 0;
      return {
        id: e.id,
        source: e.id,
        u: e.u,
        v: e.v,
        label: problem === 'flow' ? `${fmt(f)}/${fmt(e.w)}` : fmt(e.w),
        state: step?.edges[e.id] ?? 'idle',
        flow: e.w > 0 ? f / e.w : 0,
        full: problem === 'flow' && e.w > 0 && f >= e.w,
        back: false,
      };
    });
  }, [graph.edges, step, showResidual, problem]);

  const shapes = useMemo(() => edgeShapes(graph.nodes, drawn, directed), [graph.nodes, drawn, directed]);
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph.nodes]);

  const toWorld = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    return { x: view.x + (e.clientX - r.left - size.w / 2) / view.k, y: view.y + (e.clientY - r.top - size.h / 2) / view.k };
  };
  const toScreen = (p: { x: number; y: number }) => ({ x: (p.x - view.x) * view.k + size.w / 2, y: (p.y - view.y) * view.k + size.h / 2 });

  const clickNode = (id: string) => {
    if (tool !== 'edge') {
      setSelection({ kind: 'node', id });
      return;
    }
    if (!from) {
      setFrom(id);
    } else if (from === id) {
      setFrom(null);
    } else if (graph.edges.length < MAX_EDGES) {
      const next = withEdge(graph, from, id, 1);
      onChange({ ...instance, graph: next.graph });
      setFrom(null);
      setSelection({ kind: 'edge', id: next.id });
    }
  };

  const onDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const target = e.target as Element;
    const id = target.closest('[data-node]')?.getAttribute('data-node') ?? null;
    const edge = target.closest('[data-edge]')?.getAttribute('data-edge') ?? null;
    if (!id && edge && tool !== 'node') {
      setSelection({ kind: 'edge', id: edge });
      return;
    }
    setSelection(null);
    drag.current = { id, x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: RPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
    d.moved = true;
    if (d.id) {
      const p = toWorld(e);
      props.onMove(d.id, Math.round(p.x), Math.round(p.y));
    } else {
      touched.current = true;
      setView((v) => ({ ...v, x: d.vx - (e.clientX - d.x) / v.k, y: d.vy - (e.clientY - d.y) / v.k }));
    }
  };
  const onUp = (e: RPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved) return;
    if (d.id) clickNode(d.id);
    else if (tool === 'node' && graph.nodes.length < MAX_NODES) {
      const p = toWorld(e);
      const id = nextNodeId(graph);
      onChange({
        graph: withNode(graph, id, { x: Math.round(p.x), y: Math.round(p.y) }),
        s: instance.s || id,
        // Khi mới chỉ đặt đỉnh, đích t đi theo đỉnh vừa thêm.
        t: directed && instance.s && (!t || (!graph.edges.length && t === graph.nodes.at(-1)!.id)) ? id : t,
      });
    } else setFrom(null);
  };

  const selectedNode = selection?.kind === 'node' ? byId.get(selection.id) : undefined;
  const selectedEdge = selection?.kind === 'edge' ? graph.edges.find((e) => e.id === selection.id) : undefined;
  const edgeAnchor = selectedEdge && (shapes.get(selectedEdge.id) ?? shapes.get(`${selectedEdge.id}+`) ?? shapes.get(`${selectedEdge.id}-`));
  const anchor = selectedNode ? toScreen(selectedNode) : edgeAnchor ? toScreen(edgeAnchor.label) : null;

  const role = (id: string) => {
    if (id === s && (directed || usesStart)) return id === 's' ? '' : problem === 'mst' ? 'gốc' : 's';
    if (id === t && directed) return id === 't' ? '' : 't';
    return '';
  };

  return (
    <div className={`canvas tool-${tool}`} ref={box}>
      <svg width={size.w} height={size.h} role="img" aria-label="Hình vẽ đồ thị" onPointerDown={onDown} onPointerMove={onPointerMove} onPointerUp={onUp} onPointerCancel={() => (drag.current = null)}>
        <defs>
          <pattern id="dots" width="26" height="26" patternUnits="userSpaceOnUse">
            <circle cx="13" cy="13" r="1.1" className="dot" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#dots)" />
        <g transform={`translate(${size.w / 2 - view.x * view.k} ${size.h / 2 - view.y * view.k}) scale(${view.k})`}>
          {drawn.map((e) => {
            const shape = shapes.get(e.id)!;
            const back = e.state.endsWith('Back');
            const state = e.state.replace('Back', '');
            const line = back ? shape.reverse : shape.d;
            return (
              <g key={e.id} data-edge={e.source} className={`edge edge-${state}${e.flow > 0 ? ' has-flow' : ''}${e.back ? ' residual-back' : ''}${hoverEdge === e.source || selectedEdge?.id === e.source ? ' focus' : ''}`}>
                <path className="hit" d={shape.d} />
                <path className="line" d={shape.d} style={e.flow > 0 ? { strokeWidth: 3.5 + 4.5 * e.flow } : undefined} />
                {directed && <polygon className="arrow" points={shape.arrow} />}
                {e.flow > 0 && state !== 'path' && <path className="stream" d={shape.d} />}
                {state === 'path' && directed && <path className="stream strong" d={line} />}
                {state === 'scan' && <path key={stepKey} className="sweep" d={line} pathLength={1} />}
              </g>
            );
          })}
          {drawn.map((e) => {
            const { label } = shapes.get(e.id)!;
            const w = e.label.length * 8.4 + 12;
            return (
              <g key={e.id} data-edge={e.source} className={`label label-${e.state.replace('Back', '')}${e.full ? ' full' : ''}`} transform={`translate(${label.x} ${label.y})`}>
                <rect x={-w / 2} y={-11} width={w} height={22} rx={11} />
                <text dy="0.35em">{e.label}</text>
              </g>
            );
          })}
          {graph.nodes.map((n) => {
            const state = step?.nodes[n.id] ?? 'idle';
            const group = step?.groups?.[n.id];
            const badge = step?.badges?.[n.id];
            const at = badge !== undefined ? badgePosition(n, byId, graph.edges) : null;
            const tag = role(n.id);
            return (
              <g key={n.id}>
                <g
                  data-node={n.id}
                  className={`node node-${state}${from === n.id ? ' picked' : ''}${group !== undefined ? ' grouped' : ''}${n.id === s && (directed || usesStart) ? ' is-s' : ''}${n.id === t && directed ? ' is-t' : ''}`}
                  style={group !== undefined ? { ['--g' as string]: `var(--group-${group % 8})` } : undefined}
                  transform={`translate(${n.x} ${n.y})`}
                >
                  {state === 'current' && <circle key={stepKey} className="pulse" r={NODE_R} />}
                  <circle className="disc" r={NODE_R} />
                  <text dy={tag ? '0.12em' : '0.35em'}>{n.id}</text>
                  {tag && <text className="tag" dy="1.55em">{tag}</text>}
                </g>
                {at && (
                  <g className="badge" transform={`translate(${at.x} ${at.y})`}>
                    <rect x={-(badge!.length * 7.6 + 30) / 2} y={-10} width={badge!.length * 7.6 + 30} height={20} rx={5} />
                    <text dy="0.35em">d={badge}</text>
                  </g>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      {!graph.nodes.length && (
        <div className="empty">
          <strong>Bấm vào đây để đặt đỉnh đầu tiên</strong>
          <span>Đặt đủ các đỉnh rồi chọn "{directed ? 'Thêm cung' : 'Thêm cạnh'}" để nối. Bạn cũng có thể điền bảng hoặc dán văn bản ở khung dữ liệu vào.</span>
        </div>
      )}

      <div className="toolbar">
        <div className="segmented" role="group" aria-label="Công cụ vẽ">
          {([['move', 'Chọn'], ['node', 'Thêm đỉnh'], ['edge', directed ? 'Thêm cung' : 'Thêm cạnh']] as const).map(([id, label]) => (
            <button
              key={id}
              aria-pressed={tool === id}
              onClick={() => {
                setTool(id);
                setFrom(null);
                setSelection(null);
              }}
            >
              <Icon name={id} />
              {label}
            </button>
          ))}
        </div>
        <button className="icon-button" onClick={props.onUndo} disabled={!props.canUndo} aria-label="Hoàn tác" title="Hoàn tác (Ctrl+Z)">
          <Icon name="undo" />
        </button>
        <button className="icon-button" onClick={props.onRelayout} disabled={graph.nodes.length < 2} aria-label="Sắp xếp lại hình" title="Sắp xếp lại hình">
          <Icon name="layout" />
        </button>
        {problem === 'flow' && (
          <div className="segmented push" role="group" aria-label="Kiểu hiển thị">
            <button aria-pressed={!residualView} onClick={() => setResidualView(false)}>Luồng f/c</button>
            <button aria-pressed={residualView} onClick={() => setResidualView(true)} disabled={!step}>Thặng dư Gf</button>
          </div>
        )}
      </div>

      <div className="canvas-foot">
        <p className="hint">{tool === 'edge' && from ? `Đang nối từ ${from}. Bấm vào đỉnh thứ hai.` : HINTS[tool]}</p>
        <ul className="legend">
          {(showResidual ? [['scan', 'đang xét'], ['seen', 'cây BFS'], ['path', 'đường tăng luồng'], ['back', 'cung ngược']] : LEGEND[problem]).map(([k, label]) => (
            <li key={k}><i className={`swatch swatch-${k}`} />{label}</li>
          ))}
        </ul>
      </div>

      <div className="zoom">
        <button className="icon-button" onClick={() => zoom(1.25)} aria-label="Phóng to"><Icon name="plus" /></button>
        <button className="icon-button" onClick={() => zoom(0.8)} aria-label="Thu nhỏ"><Icon name="minus" /></button>
        <button className="icon-button" onClick={fit} aria-label="Vừa khung hình" title="Vừa khung hình"><Icon name="fit" /></button>
      </div>

      {anchor && selection && (
        <div
          className="popover"
          style={{
            left: Math.min(Math.max(anchor.x, 125), Math.max(125, size.w - 125)),
            ...(anchor.y > size.h / 2 ? { bottom: size.h - anchor.y + 34 } : { top: anchor.y + 34 }),
          }}
        >
          {selectedEdge && (
            <Field
              key={selectedEdge.id}
              label={`${problem === 'flow' ? 'Khả năng' : 'Trọng số'} ${selectedEdge.u}${directed ? '→' : '–'}${selectedEdge.v}`}
              value={String(selectedEdge.w)}
              check={(x) => (parseWeight(x) === null ? 'Cần nhập một số.' : problem !== 'mst' && parseWeight(x)! < 0 ? 'Không được âm.' : null)}
              onCommit={(x) => onChange({ ...instance, graph: updateEdge(graph, { ...selectedEdge, w: parseWeight(x)! }) })}
              onDone={() => setSelection(null)}
            />
          )}
          {selectedNode && (
            <>
              <Field
                key={selectedNode.id}
                label="Tên đỉnh"
                value={selectedNode.id}
                check={(x) => (!LABEL.test(x) ? 'Dùng 1 đến 4 chữ hoặc số.' : x !== selectedNode.id && byId.has(x) ? 'Tên này đã có.' : null)}
                onCommit={(x) => onChange(renameNode(instance, selectedNode.id, x))}
                onDone={() => setSelection(null)}
              />
              {directed && (
                <div className="popover-row">
                  <button disabled={selectedNode.id === s} onClick={() => onChange({ ...instance, s: selectedNode.id, t: t === selectedNode.id ? s : t })}>Đặt làm s</button>
                  <button disabled={selectedNode.id === t} onClick={() => onChange({ ...instance, t: selectedNode.id, s: s === selectedNode.id ? t : s })}>Đặt làm t</button>
                </div>
              )}
              {usesStart && !directed && (
                <button disabled={selectedNode.id === s} onClick={() => onChange({ ...instance, s: selectedNode.id })}>Bắt đầu từ đỉnh này</button>
              )}
            </>
          )}
          <button
            className="danger"
            onClick={() => {
              onChange(selectedEdge ? { ...instance, graph: removeEdge(graph, selectedEdge.id) } : removeNode(instance, selection.id));
              setSelection(null);
            }}
          >
            {selectedEdge ? (directed ? 'Xóa cung' : 'Xóa cạnh') : 'Xóa đỉnh'}
          </button>
        </div>
      )}
    </div>
  );
}

function Field(props: { label: string; value: string; check: (x: string) => string | null; onCommit: (x: string) => void; onDone: () => void }) {
  const [draft, setDraft] = useState(props.value);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.select(), []);
  const text = draft.trim();
  const error = props.check(text);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (error) return;
        if (text !== props.value) props.onCommit(text);
        props.onDone();
      }}
    >
      <label>
        {props.label}
        <span className="popover-row">
          <input ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} aria-invalid={!!error} />
          <button className="primary" disabled={!!error}>Lưu</button>
        </span>
      </label>
      {error && <p className="field-error">{error}</p>}
    </form>
  );
}

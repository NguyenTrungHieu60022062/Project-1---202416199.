import { useEffect, useRef, useState } from 'react';
import { byLabel } from '../algorithms/util';
import { emptyInstance, removeEdge, updateEdge, withEdge } from '../edit';
import { EXAMPLES, randomInstance } from '../examples';
import { autoLayout } from '../layout';
import { LABEL, parseText, parseWeight, toText } from '../parse';
import type { GEdge, Instance, MstAlgorithm, Problem } from '../types';
import { MAX_EDGES, MAX_NODES } from '../validate';
import { download } from '../download';
import { Icon } from './Icon';

interface Props {
  problem: Problem;
  mst: MstAlgorithm;
  instance: Instance;
  errors: string[];
  onMst: (mst: MstAlgorithm) => void;
  onChange: (next: Instance, refit?: boolean) => void;
  onTable: (next: Instance) => void;
  onHoverEdge: (id: string | null) => void;
}

export function InputPanel({ problem, mst, instance, errors, onMst, onChange, onTable, onHoverEdge }: Props) {
  const [tab, setTab] = useState<'table' | 'text'>('table');
  const [count, setCount] = useState('7');
  const labels = instance.graph.nodes.map((n) => n.id).sort(byLabel);
  const n = Number(count);
  const countOk = Number.isInteger(n) && n >= 2 && n <= 20;

  return (
    <aside className="panel input-panel" aria-label="Dữ liệu vào">
      <section>
        <h2>Dữ liệu vào</h2>
        <h3>Tự nhập bên dưới, hoặc dùng mẫu có sẵn</h3>
        <div className="examples">
          {EXAMPLES[problem].map((e) => (
            <button key={e.name} onClick={() => onChange(e.make(), true)}>{e.name}</button>
          ))}
        </div>
        <form
          className="random"
          onSubmit={(e) => {
            e.preventDefault();
            if (countOk) onChange(randomInstance(problem, n, Math.floor(Math.random() * 1e9)), true);
          }}
        >
          <button disabled={!countOk}>Tạo ngẫu nhiên</button>
          <label>
            <input value={count} onChange={(e) => setCount(e.target.value)} inputMode="numeric" aria-invalid={!countOk} aria-label="Số đỉnh, từ 2 đến 20" title="Từ 2 đến 20" /> đỉnh
          </label>
        </form>
      </section>

      {problem === 'mst' && (
        <section>
          <h3>Thuật toán</h3>
          <div className="segmented wide" role="group" aria-label="Thuật toán">
            <button aria-pressed={mst === 'kruskal'} onClick={() => onMst('kruskal')}>Kruskal</button>
            <button aria-pressed={mst === 'prim'} onClick={() => onMst('prim')}>Prim</button>
          </div>
        </section>
      )}

      {(problem !== 'mst' || mst === 'prim') && (
        <section className="ends">
          <Pick label={problem === 'mst' ? 'Bắt đầu từ' : 'Nguồn s'} value={instance.s} labels={labels} onPick={(s) => onChange({ ...instance, s, t: s === instance.t ? instance.s : instance.t })} />
          {problem !== 'mst' && (
            <Pick label="Đích t" value={instance.t} labels={labels} onPick={(t) => onChange({ ...instance, t, s: t === instance.s ? instance.t : instance.s })} />
          )}
        </section>
      )}

      {labels.length > 0 && errors.length > 0 && (
        <div className={`notice ${instance.graph.edges.length ? 'error' : 'warn'}`} role="status">
          {errors.slice(0, 4).map((e) => <p key={e}>{e}</p>)}
        </div>
      )}

      <section className="grow">
        <div className="tabs" role="tablist" aria-label="Cách nhập">
          <button role="tab" aria-selected={tab === 'table'} onClick={() => setTab('table')}>Bảng {problem === 'mst' ? 'cạnh' : 'cung'}</button>
          <button role="tab" aria-selected={tab === 'text'} onClick={() => setTab('text')}>Văn bản, tệp</button>
        </div>
        {tab === 'table' ? (
          <EdgeTable problem={problem} instance={instance} onChange={onChange} onTable={onTable} onHoverEdge={onHoverEdge} />
        ) : (
          <TextInput key={problem} problem={problem} instance={instance} onChange={onChange} />
        )}
      </section>
    </aside>
  );
}

function Pick({ label, value, labels, onPick }: { label: string; value: string; labels: string[]; onPick: (x: string) => void }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onPick(e.target.value)}>
        {!labels.includes(value) && <option value={value}>chọn…</option>}
        {labels.map((x) => <option key={x}>{x}</option>)}
      </select>
    </label>
  );
}

type Draft = { u: string; v: string; w: string };

function checkDraft(d: Draft, problem: Problem, instance: Instance): string | null {
  const u = d.u.trim();
  const v = d.v.trim();
  if (!LABEL.test(u) || !LABEL.test(v)) return 'Tên đỉnh gồm 1 đến 4 chữ cái hoặc chữ số.';
  if (u === v) return 'Hai đầu phải là hai đỉnh khác nhau.';
  const w = parseWeight(d.w);
  if (w === null) return `${problem === 'flow' ? 'Khả năng thông qua' : 'Trọng số'} phải là một số.`;
  if (w < 0 && problem !== 'mst') return `${problem === 'flow' ? 'Khả năng thông qua' : 'Trọng số'} không được âm.`;
  const ids = new Set(instance.graph.nodes.map((n) => n.id)).add(u).add(v);
  if (ids.size > MAX_NODES) return `Tối đa ${MAX_NODES} đỉnh.`;
  return null;
}

function EdgeTable({ problem, instance, onChange, onTable, onHoverEdge }: Only<'problem' | 'instance' | 'onChange' | 'onTable' | 'onHoverEdge'>) {
  const [error, setError] = useState<string | null>(null);
  const { graph } = instance;
  useEffect(() => setError(null), [graph.edges]);
  return (
    <div className="edge-table">
      <div className="edge-row head">
        <span>{problem === 'mst' ? 'u' : 'Từ u'}</span>
        <span>{problem === 'mst' ? 'v' : 'Đến v'}</span>
        <span>{problem === 'flow' ? 'c(u,v)' : 'w(u,v)'}</span>
      </div>
      <div className="edge-rows">
        {graph.edges.map((e) => (
          <EdgeRow
            key={`${e.id} ${e.u} ${e.v} ${e.w}`}
            edge={e}
            onHover={onHoverEdge}
            onCommit={(d) => {
              const problemText = checkDraft(d, problem, instance);
              setError(problemText);
              if (problemText) return false;
              onTable({ ...instance, graph: updateEdge(graph, { id: e.id, u: d.u.trim(), v: d.v.trim(), w: parseWeight(d.w)! }) });
              return true;
            }}
            onRemove={() => onChange({ ...instance, graph: removeEdge(graph, e.id) })}
          />
        ))}
      </div>
      <AddRow
        onAdd={(d) => {
          const problemText = graph.edges.length >= MAX_EDGES ? `Tối đa ${MAX_EDGES} cạnh.` : checkDraft(d, problem, instance);
          setError(problemText);
          if (problemText) return false;
          const u = d.u.trim();
          const v = d.v.trim();
          onTable({ graph: withEdge(graph, u, v, parseWeight(d.w)!).graph, s: instance.s || u, t: instance.t || (problem === 'mst' ? '' : v) });
          return true;
        }}
      />
      {error && <p className="field-error" role="alert">{error}</p>}
      <p className="muted count">{graph.nodes.length} đỉnh, {graph.edges.length} {problem === 'mst' ? 'cạnh' : 'cung'}. Nhập tên mới để tạo thêm đỉnh.</p>
      {graph.nodes.length > 0 && (
        <button className="quiet" onClick={() => onChange(emptyInstance(), true)}>Xóa hết để nhập mới</button>
      )}
    </div>
  );
}

type Only<K extends keyof Props> = { [P in K]: Props[P] };

function EdgeRow({ edge, onCommit, onRemove, onHover }: { edge: GEdge; onCommit: (d: Draft) => boolean; onRemove: () => void; onHover: (id: string | null) => void }) {
  const original = { u: edge.u, v: edge.v, w: String(edge.w) };
  const [draft, setDraft] = useState<Draft>(original);
  const [bad, setBad] = useState(false);
  const commit = () => {
    if (draft.u === original.u && draft.v === original.v && draft.w === original.w) setBad(false);
    else setBad(!onCommit(draft));
  };
  return (
    <form
      className={`edge-row${bad ? ' bad' : ''}`}
      onMouseEnter={() => onHover(edge.id)}
      onMouseLeave={() => onHover(null)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) commit();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        commit();
      }}
    >
      {(['u', 'v', 'w'] as const).map((k) => (
        <input key={k} value={draft[k]} aria-label={`${k} của ${edge.u}, ${edge.v}`} inputMode={k === 'w' ? 'decimal' : undefined} onFocus={(e) => e.target.select()} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
      ))}
      <button type="button" className="icon-button small" onClick={onRemove} aria-label={`Xóa ${edge.u}, ${edge.v}`}><Icon name="close" /></button>
      <button type="submit" hidden />
    </form>
  );
}

function AddRow({ onAdd }: { onAdd: (d: Draft) => boolean }) {
  const [draft, setDraft] = useState<Draft>({ u: '', v: '', w: '' });
  const first = useRef<HTMLInputElement>(null);
  return (
    <form
      className="edge-row add"
      onSubmit={(e) => {
        e.preventDefault();
        if (!onAdd(draft)) return;
        setDraft({ u: '', v: '', w: '' });
        first.current?.focus();
      }}
    >
      {(['u', 'v', 'w'] as const).map((k) => (
        <input key={k} ref={k === 'u' ? first : undefined} value={draft[k]} placeholder={k} aria-label={`${k} của cạnh mới`} inputMode={k === 'w' ? 'decimal' : undefined} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
      ))}
      <button className="icon-button small" aria-label="Thêm cạnh" title="Thêm (Enter)"><Icon name="plus" /></button>
    </form>
  );
}

function TextInput({ problem, instance, onChange }: Only<'problem' | 'instance' | 'onChange'>) {
  const source = toText(instance, problem);
  const [draft, setDraft] = useState(source);
  const [base, setBase] = useState(source);
  const file = useRef<HTMLInputElement>(null);

  // Dữ liệu đổi ở nơi khác (vẽ chuột, ví dụ) thì nạp lại nội dung.
  useEffect(() => {
    setDraft(source);
    setBase(source);
  }, [source]);

  const parsed = parseText(draft, problem);
  const dirty = draft !== base;

  const apply = () => {
    if (parsed.errors.length || !parsed.nodes.length) return;
    const old = new Map(instance.graph.nodes.map((n) => [n.id, n]));
    const keep = parsed.nodes.length === old.size && parsed.nodes.every((id) => old.has(id));
    const { s, t } = parsed;
    const nodes = keep ? parsed.nodes.map((id) => old.get(id)!) : autoLayout(parsed.nodes, parsed.edges, problem === 'mst' ? {} : { s, t });
    setBase(draft);
    onChange({ graph: { nodes, edges: parsed.edges }, s, t: problem === 'mst' ? '' : t }, !keep);
  };

  return (
    <div className="text-input">
      <textarea value={draft} onChange={(e) => setDraft(e.target.value)} spellCheck={false} aria-label="Dữ liệu dạng văn bản" />
      {dirty && (parsed.errors.length > 0 || parsed.warnings.length > 0) && (
        <div className={`notice ${parsed.errors.length ? 'error' : 'warn'}`}>
          {(parsed.errors.length ? parsed.errors : parsed.warnings).slice(0, 4).map((e) => <p key={e}>{e}</p>)}
        </div>
      )}
      <div className="button-row">
        <button className="primary" onClick={apply} disabled={!dirty || parsed.errors.length > 0 || !parsed.nodes.length}>Dùng dữ liệu này</button>
        <button onClick={() => file.current!.click()}>Mở tệp</button>
        <button onClick={() => download('do-thi.txt', `${draft}\n`)}>Lưu tệp</button>
      </div>
      <input
        ref={file}
        type="file"
        accept=".txt,.in,.inp,.csv,text/plain"
        hidden
        onChange={async (e) => {
          const picked = e.target.files?.[0];
          e.target.value = '';
          if (picked) setDraft((await picked.text()).trim());
        }}
      />
      <div className="format muted">
        <p>Mỗi dòng có dạng:</p>
        <pre>{`n m      số đỉnh, số cạnh (dòng đầu)\nu v ${problem === 'flow' ? 'c' : 'w'}    mỗi cạnh một dòng${problem === 'mst' ? '' : '\ns t      nguồn và đích'}`}</pre>
        <p>Có thể bỏ dòng "n m" để dùng tên đỉnh bằng chữ.</p>
      </div>
    </div>
  );
}

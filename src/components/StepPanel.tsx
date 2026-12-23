import { useEffect, useRef, useState } from 'react';
import { download } from '../download';
import type { Panel, Run, Step } from '../types';

/** Chuyển **chữ** thành chữ đậm. */
function Rich({ text }: { text: string }) {
  return <>{text.split('**').map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}</>;
}

export function StepPanel({ run, empty, index, onSeek }: { run: Run | null; empty: boolean; index: number; onSeek: (i: number) => void }) {
  const [tab, setTab] = useState<'step' | 'log'>('step');
  if (!run) {
    return (
      <aside className="panel step-panel" aria-label="Giải thích">
        <section>
          <h2>{empty ? 'Chưa có đồ thị' : 'Chưa chạy được'}</h2>
          <p className="muted">
            {empty
              ? 'Khi bạn nhập xong đồ thị, lời giải thích từng bước, mã giả và các bảng sẽ hiện ở đây.'
              : 'Bổ sung dữ liệu theo thông báo ở khung dữ liệu vào, phần mô phỏng sẽ tự cập nhật.'}
          </p>
        </section>
      </aside>
    );
  }
  const step = run.steps[index];
  return (
    <aside className="panel step-panel" aria-label="Giải thích">
      <div className="algo">
        <strong>{run.name}</strong>
        <span className="muted">{run.complexity}</span>
      </div>
      <div className="tabs" role="tablist" aria-label="Nội dung giải thích">
        <button role="tab" aria-selected={tab === 'step'} onClick={() => setTab('step')}>Bước này</button>
        <button role="tab" aria-selected={tab === 'log'} onClick={() => setTab('log')}>Toàn bộ các bước</button>
      </div>
      {tab === 'step' ? <Current run={run} step={step} index={index} /> : <Log run={run} index={index} onSeek={onSeek} />}
    </aside>
  );
}

function Current({ run, step, index }: { run: Run; step: Step; index: number }) {
  return (
    <div className="scroll">
      <section className="explain" aria-live="polite">
        <p className="step-no">Bước {index + 1} / {run.steps.length}</p>
        <h2>{step.title}</h2>
        {step.text.map((x, i) => <p key={i}><Rich text={x} /></p>)}
        {step.result && (
          <div className={`result${step.result.ok ? '' : ' none'}`}>
            <span>{step.result.label}</span>
            <strong>{step.result.value}</strong>
          </div>
        )}
      </section>
      <section>
        <h3>Mã giả</h3>
        <ol className="code">
          {run.pseudocode.map((line, i) => <li key={i} className={step.lines.includes(i) ? 'on' : ''}>{line}</li>)}
        </ol>
      </section>
      {step.panels.map((p) => <PanelView key={p.title} panel={p} />)}
    </div>
  );
}

function PanelView({ panel }: { panel: Panel }) {
  const box = useRef<HTMLDivElement>(null);
  // Giữ hàng đang xét trong tầm nhìn khi bảng dài.
  useEffect(() => {
    const el = box.current;
    const row = el?.querySelector<HTMLElement>('tr.tone-active');
    if (el && row) el.scrollTop = Math.max(0, row.offsetTop - el.clientHeight / 2);
  });
  if (panel.kind === 'chips') {
    return (
      <section>
        <h3>{panel.title}</h3>
        <div className="chips">
          {panel.items.length ? (
            panel.items.map((c, i) => (
              <span key={`${c.label} ${i}`} className={`chip${c.tone ? ` tone-${c.tone}` : ''}${c.group !== undefined ? ' grouped' : ''}`} style={c.group !== undefined ? { ['--g' as string]: `var(--group-${c.group % 8})` } : undefined}>
                {c.label}
              </span>
            ))
          ) : (
            <span className="muted">{panel.empty}</span>
          )}
        </div>
      </section>
    );
  }
  return (
    <section>
      <h3>{panel.title}</h3>
      {panel.rows.length > 0 && (
        <div className="table-wrap" ref={box}>
          <table>
            <thead><tr>{panel.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
            <tbody>
              {panel.rows.map((r, i) => <tr key={i} className={r.tone ? `tone-${r.tone}` : ''}>{r.cells.map((c, j) => <td key={j}>{c}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      )}
      {panel.note && <p className="muted">{panel.note}</p>}
    </section>
  );
}

function Log({ run, index, onSeek }: { run: Run; index: number; onSeek: (i: number) => void }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = list.current;
    const row = el?.children[index] as HTMLElement | undefined;
    if (el && row) el.scrollTop = row.offsetTop - el.clientHeight / 2;
  }, [index]);
  const save = () =>
    download(
      'cac-buoc.txt',
      `${run.name}\n\n${run.steps.map((s, i) => `Bước ${i + 1}. ${s.title}\n${s.text.map((x) => `  ${x.replaceAll('**', '')}`).join('\n')}`).join('\n\n')}\n`,
    );
  return (
    <>
      <ol className="log" ref={list}>
        {run.steps.map((s, i) => (
          <li key={i} className={`${s.major ? 'major' : ''}${i === index ? ' on' : ''}`}>
            <button onClick={() => onSeek(i)} aria-current={i === index ? 'step' : undefined}>
              <span className="n">{i + 1}</span>
              {s.title}
            </button>
          </li>
        ))}
      </ol>
      <div className="log-foot"><button onClick={save}>Lưu các bước ra tệp</button></div>
    </>
  );
}

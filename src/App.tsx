import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { run as runAlgorithm } from './algorithms';
import { GraphCanvas } from './components/GraphCanvas';
import { Icon } from './components/Icon';
import { InputPanel } from './components/InputPanel';
import { Player } from './components/Player';
import { StepPanel } from './components/StepPanel';
import { emptyInstance } from './edit';
import { autoLayout } from './layout';
import { load, save } from './storage';
import type { Instance, MstAlgorithm, Problem } from './types';
import { validate } from './validate';

const PROBLEMS: [Problem, string][] = [
  ['flow', 'Luồng cực đại'],
  ['path', 'Đường đi ngắn nhất'],
  ['mst', 'Cây khung nhỏ nhất'],
];

const STEP_MS = 1700;

export function App() {
  const [saved] = useState(load);
  const [problem, setProblem] = useState<Problem>(saved?.problem ?? 'flow');
  const [mst, setMst] = useState<MstAlgorithm>(saved?.mst ?? 'kruskal');
  const [theme, setTheme] = useState<'light' | 'dark'>(
    () => saved?.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'),
  );
  const [instances, setInstances] = useState<Record<Problem, Instance>>(
    () => saved?.instances ?? { flow: emptyInstance(), path: emptyInstance(), mst: emptyInstance() },
  );
  const [history, setHistory] = useState<Record<Problem, Instance[]>>({ flow: [], path: [], mst: [] });
  const [fitKey, setFitKey] = useState(0);
  const [hoverEdge, setHoverEdge] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const layoutSeed = useRef(1);
  /** Người dùng đã tự đặt vị trí đỉnh thì không tự xếp lại hình nữa. */
  const placedByHand = useRef<Record<Problem, boolean>>({ flow: !!saved, path: !!saved, mst: !!saved });

  const instance = instances[problem];
  const errors = useMemo(() => validate(problem, instance), [problem, instance]);

  // Di chuyển đỉnh không làm đổi các bước, nên khóa tính toán bỏ qua tọa độ.
  const dataKey = JSON.stringify([problem, mst, instance.s, instance.t, instance.graph.nodes.map((n) => n.id), instance.graph.edges]);
  const run = useMemo(() => (errors.length ? null : runAlgorithm(problem, instance, mst)), [dataKey]);

  const [position, setPosition] = useState({ dataKey, index: 0 });
  const index = position.dataKey === dataKey ? position.index : 0;
  const last = (run?.steps.length ?? 0) - 1;
  const seek = useCallback((i: number) => setPosition({ dataKey, index: Math.max(0, Math.min(last, i)) }), [dataKey, last]);
  const step = run?.steps[index] ?? null;

  useEffect(() => setPlaying(false), [dataKey]);

  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => seek(index + 1), STEP_MS / speed);
    return () => clearTimeout(timer);
  }, [playing, index, last, speed, seek]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    save({ problem, mst, theme, instances });
  }, [problem, mst, theme, instances]);

  const change = (next: Instance, refit = false) => {
    setHistory((h) => ({ ...h, [problem]: [...h[problem].slice(-49), instance] }));
    setInstances((all) => ({ ...all, [problem]: next }));
    if (refit) {
      placedByHand.current[problem] = false;
      setFitKey((k) => k + 1);
    }
  };

  const changeOnCanvas = (next: Instance) => {
    placedByHand.current[problem] = true;
    change(next);
  };

  /** Nhập bằng bảng: có đỉnh mới thì xếp lại hình, trừ khi người dùng đã tự đặt vị trí. */
  const changeInTable = (next: Instance) => {
    const { graph, s, t } = next;
    const grew = graph.nodes.length > instance.graph.nodes.length;
    if (!grew) change(next);
    else if (placedByHand.current[problem] && instance.graph.nodes.length) {
      change(next);
      setFitKey((k) => k + 1);
    } else {
      const nodes = autoLayout(graph.nodes.map((n) => n.id), graph.edges, problem === 'mst' ? {} : { s, t });
      change({ ...next, graph: { ...graph, nodes } }, true);
    }
  };

  const undo = () => {
    const previous = history[problem].at(-1);
    if (!previous) return;
    setHistory((h) => ({ ...h, [problem]: h[problem].slice(0, -1) }));
    setInstances((all) => ({ ...all, [problem]: previous }));
    // Hoàn tác một thao tác nhỏ thì giữ nguyên khung nhìn và công cụ đang dùng.
    if (Math.abs(previous.graph.nodes.length - instance.graph.nodes.length) > 1) setFitKey((k) => k + 1);
  };

  const move = (id: string, x: number, y: number) => {
    placedByHand.current[problem] = true;
    setInstances((all) => {
      const { graph } = all[problem];
      return { ...all, [problem]: { ...all[problem], graph: { ...graph, nodes: graph.nodes.map((n) => (n.id === id ? { id, x, y } : n)) } } };
    });
  };

  const relayout = () => {
    layoutSeed.current += 1;
    const { graph, s, t } = instance;
    const ends = problem === 'mst' ? {} : { s, t };
    change({ ...instance, graph: { ...graph, nodes: autoLayout(graph.nodes.map((n) => n.id), graph.edges, { ...ends, seed: layoutSeed.current }) } }, true);
  };

  const play = (on: boolean) => {
    if (!run) return;
    if (on && index >= last) seek(0);
    setPlaying(on);
  };
  const manualSeek = (i: number) => {
    setPlaying(false);
    seek(i);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, select')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      } else if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      } else if (e.key === ' ' && !el.closest('button')) {
        e.preventDefault();
        play(!playing);
      } else if (e.key === 'ArrowRight') manualSeek(index + 1);
      else if (e.key === 'ArrowLeft') manualSeek(index - 1);
      else if (e.key === 'Home') manualSeek(0);
      else if (e.key === 'End') manualSeek(last);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="app">
      <header className="top">
        <h1>Mô phỏng thuật toán đồ thị</h1>
        <nav aria-label="Bài toán">
          {PROBLEMS.map(([id, label]) => (
            <button
              key={id}
              aria-current={problem === id ? 'page' : undefined}
              onClick={() => {
                setProblem(id);
                setFitKey((k) => k + 1);
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        <button className="icon-button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Dùng nền sáng' : 'Dùng nền tối'} title={theme === 'dark' ? 'Nền sáng' : 'Nền tối'}>
          <Icon name="theme" />
        </button>
      </header>
      <InputPanel problem={problem} mst={mst} instance={instance} errors={errors} onMst={setMst} onChange={change} onTable={changeInTable} onHoverEdge={setHoverEdge} />
      <main>
        <GraphCanvas
          problem={problem}
          usesStart={problem === 'mst' && mst === 'prim'}
          instance={instance}
          step={step}
          stepKey={`${problem} ${mst} ${index}`}
          fitKey={fitKey}
          hoverEdge={hoverEdge}
          canUndo={history[problem].length > 0}
          onChange={changeOnCanvas}
          onMove={move}
          onUndo={undo}
          onRelayout={relayout}
        />
      </main>
      <StepPanel run={run} empty={!instance.graph.nodes.length} index={index} onSeek={manualSeek} />
      <Player steps={run?.steps ?? []} index={index} playing={playing} speed={speed} onSeek={manualSeek} onPlay={play} onSpeed={setSpeed} />
    </div>
  );
}

import type { Step } from '../types';
import { Icon } from './Icon';

export const SPEEDS = [0.5, 1, 2, 4];

interface Props {
  steps: Step[];
  index: number;
  playing: boolean;
  speed: number;
  onSeek: (i: number) => void;
  onPlay: (on: boolean) => void;
  onSpeed: (x: number) => void;
}

export function Player({ steps, index, playing, speed, onSeek, onPlay, onSpeed }: Props) {
  const last = steps.length - 1;
  const none = steps.length === 0;
  const prevStage = steps.findLastIndex((s, i) => i < index && !!s.major);
  const nextStage = steps.findIndex((s, i) => i > index && !!s.major);
  const button = (icon: Parameters<typeof Icon>[0]['name'], label: string, to: number, disabled: boolean) => (
    <button className="icon-button" onClick={() => onSeek(to)} disabled={none || disabled} aria-label={label} title={label}>
      <Icon name={icon} />
    </button>
  );
  return (
    <footer className="player">
      <div className="transport">
        {button('first', 'Về đầu', 0, index === 0)}
        {button('prevStage', 'Giai đoạn trước', Math.max(0, prevStage), index === 0)}
        {button('prev', 'Lùi một bước (←)', index - 1, index === 0)}
        <button className="play" onClick={() => onPlay(!playing)} disabled={none} aria-label={playing ? 'Tạm dừng' : 'Chạy'} title="Chạy hoặc dừng (phím cách)">
          <Icon name={playing ? 'pause' : 'play'} />
        </button>
        {button('next', 'Tiến một bước (→)', index + 1, index >= last)}
        {button('nextStage', 'Giai đoạn sau', nextStage < 0 ? last : nextStage, index >= last)}
        {button('last', 'Đến kết quả', last, index >= last)}
      </div>
      <div className="timeline">
        <div className="ticks" aria-hidden="true">
          {last > 0 && last < 200 && steps.map((s, i) => s.major && <i key={i} style={{ left: `${(i / last) * 100}%` }} />)}
        </div>
        <input
          type="range"
          min={0}
          max={Math.max(0, last)}
          value={none ? 0 : index}
          disabled={none}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Chọn bước"
          style={{ ['--done' as string]: `${last > 0 ? (index / last) * 100 : 0}%` }}
        />
      </div>
      <span className="counter">{none ? '–' : `${index + 1} / ${steps.length}`}</span>
      <div className="segmented" role="group" aria-label="Tốc độ">
        {SPEEDS.map((x) => <button key={x} aria-pressed={speed === x} onClick={() => onSpeed(x)}>{String(x).replace('.', ',')}×</button>)}
      </div>
    </footer>
  );
}

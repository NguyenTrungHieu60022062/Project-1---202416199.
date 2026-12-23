const PATHS = {
  first: 'M6 5v14M19 5l-9 7 9 7z',
  last: 'M18 5v14M5 5l9 7-9 7z',
  prev: 'M15 5l-8 7 8 7',
  next: 'M9 5l8 7-8 7',
  prevStage: 'M12 5l-8 7 8 7M20 5l-8 7 8 7',
  nextStage: 'M12 5l8 7-8 7M4 5l8 7-8 7',
  play: 'M7 4l13 8-13 8z',
  pause: 'M8 5v14M16 5v14',
  move: 'M5 3l14 8-6 2-3 6z',
  node: 'M12 5a7 7 0 100 14 7 7 0 000-14zM12 9v6M9 12h6',
  edge: 'M7 17L17 7M5 19a2 2 0 100-.01M19 5a2 2 0 100-.01',
  undo: 'M9 14l-5-5 5-5M4 9h10a6 6 0 010 12h-3',
  layout: 'M5 5h5v5H5zM14 14h5v5h-5zM10 8h7v6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  close: 'M6 6l12 12M18 6L6 18',
  theme: 'M20 14A8 8 0 1110 4a7 7 0 0010 10z',
} as const;

export type IconName = keyof typeof PATHS;

const FILLED = new Set<IconName>(['play', 'first', 'last']);

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill={FILLED.has(name) ? 'currentColor' : 'none'}>
      <path d={PATHS[name]} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

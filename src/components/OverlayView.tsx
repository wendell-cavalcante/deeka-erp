import type { NfItem } from '../types';
import { Controls, progressMessage } from './Controls';

interface Props {
  items: NfItem[];
  running: boolean;
  paused: boolean;
  error: string | null;
  onPlay: () => void;
  onPause: () => void;
}

export function OverlayView({ items, running, paused, error, onPlay, onPause }: Props) {
  const done = items.filter((i) => i.status === 'done').length;
  return (
    <main className="flex flex-1 flex-col justify-center gap-3 px-3">
      <div key={done} className={`animate-fade-in text-center font-semibold ${error ? 'text-xs leading-tight' : 'text-lg'}`}>
        {error ?? progressMessage(done, items.length)}
      </div>
      <Controls running={running} paused={paused} canPlay={items.length > 0} onPlay={onPlay} onPause={onPause} />
    </main>
  );
}

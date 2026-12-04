import { PauseIcon, PlayIcon } from './Icons';

interface Props {
  running: boolean;
  paused: boolean;
  canPlay: boolean;
  onPlay: () => void;
  onPause: () => void;
}

const base =
  'flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-all duration-150 active:scale-95 disabled:opacity-40 disabled:active:scale-100';

/** Botões Play / Pausar — compartilhados entre a tela principal e o overlay. */
export function Controls({ running, paused, canPlay, onPlay, onPause }: Props) {
  const playDisabled = !canPlay || (running && !paused);
  const pauseDisabled = !running || paused;
  return (
    <div className="flex gap-2.5">
      <button
        onClick={onPlay}
        disabled={playDisabled}
        title="Play (F1)"
        className={`${base} bg-black text-white enabled:hover:opacity-85 dark:bg-white dark:text-black`}
      >
        <PlayIcon /> Play
      </button>
      <button
        onClick={onPause}
        disabled={pauseDisabled}
        className={`${base} bg-danger text-white enabled:hover:bg-danger-hover`}
      >
        <PauseIcon /> Pausar
      </button>
    </div>
  );
}

export function progressMessage(done: number, total: number) {
  if (total === 0) return 'Nenhum item carregado';
  if (done === total) return `Concluído: ${total} itens`;
  return `Faltam ${total - done} de ${total} itens`;
}

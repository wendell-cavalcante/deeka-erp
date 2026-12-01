interface Props {
  running: boolean;
  paused: boolean;
  canPlay: boolean;
  onPlay: () => void;
  onPause: () => void;
}

/** Botões Play / Pausar — compartilhados entre a tela principal e o overlay. */
export function Controls({ running, paused, canPlay, onPlay, onPause }: Props) {
  const playDisabled = !canPlay || (running && !paused);
  const pauseDisabled = !running || paused;
  return (
    <div className="flex gap-2">
      <button
        onClick={onPlay}
        disabled={playDisabled}
        className="flex-1 rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white transition-opacity disabled:opacity-40 dark:bg-white dark:text-black"
      >
        ▶ Play
      </button>
      <button
        onClick={onPause}
        disabled={pauseDisabled}
        className="flex-1 rounded-lg bg-danger px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-danger-hover disabled:opacity-40"
      >
        ⏸ Pausar
      </button>
    </div>
  );
}

export function progressMessage(done: number, total: number) {
  if (total === 0) return 'Nenhum item carregado';
  if (done === total) return `Concluído: ${total} itens`;
  return `Faltam ${total - done} de ${total} itens`;
}

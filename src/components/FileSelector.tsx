import { ChevronDownIcon, FolderIcon, RefreshIcon } from './Icons';

interface Props {
  fileName: string | null;
  sheetNames: string[];
  sheet: string;
  disabled: boolean;
  onPick: () => void;
  onSheet: (name: string) => void;
  canReset: boolean;
  onReset: () => void;
}

export function FileSelector({ fileName, sheetNames, sheet, disabled, onPick, onSheet, canReset, onReset }: Props) {
  return (
    <section className="rounded-xl border border-line bg-surface p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-semibold">Seleção</span>
        <button
          onClick={onReset}
          disabled={!canReset}
          title="Volta todos os itens para Aguardando"
          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted hover:bg-line hover:text-fg active:scale-95 disabled:opacity-40"
        >
          <RefreshIcon className="h-3.5 w-3.5" /> Reiniciar itens
        </button>
      </div>
      <div className="flex items-center gap-3">
        <button
          onClick={onPick}
          disabled={disabled}
          title={fileName ?? undefined}
          className="flex max-w-[45%] items-center gap-2 rounded-lg border border-line bg-canvas px-4 py-2.5 text-sm hover:bg-line active:scale-[0.98] disabled:opacity-50"
        >
          <FolderIcon className="h-5 w-5 shrink-0" />
          <span className="truncate">{fileName ?? 'Escolher Arquivo Excel'}</span>
        </button>

        <span className="h-9 w-px bg-line" />

        <div className="relative min-w-0 flex-1">
          <select
            value={sheet}
            onChange={(e) => onSheet(e.target.value)}
            disabled={disabled || sheetNames.length === 0}
            className="w-full cursor-pointer appearance-none rounded-lg border border-line bg-canvas py-2.5 pl-3 pr-9 text-sm outline-none hover:bg-line/50 disabled:opacity-50"
          >
            {sheetNames.length === 0 && <option>Escolha uma planilha</option>}
            {sheetNames.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        </div>
      </div>
    </section>
  );
}

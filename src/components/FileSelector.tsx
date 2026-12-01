interface Props {
  fileName: string | null;
  sheetNames: string[];
  sheet: string;
  disabled: boolean;
  onPick: () => void;
  onSheet: (name: string) => void;
}

export function FileSelector({ fileName, sheetNames, sheet, disabled, onPick, onSheet }: Props) {
  return (
    <section className="rounded-xl border border-line bg-surface p-3">
      <div className="mb-2 text-sm font-semibold">Seleção</div>
      <div className="flex items-center gap-3">
        <button
          onClick={onPick}
          disabled={disabled}
          className="max-w-[48%] truncate rounded-lg border border-line bg-canvas px-4 py-2 text-sm hover:bg-line disabled:opacity-50"
          title={fileName ?? undefined}
        >
          {fileName ?? 'Escolher Arquivo Excel'}
        </button>
        <select
          value={sheet}
          onChange={(e) => onSheet(e.target.value)}
          disabled={disabled || sheetNames.length === 0}
          className="min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3 py-2 text-sm outline-none disabled:opacity-50"
        >
          {sheetNames.length === 0 && <option>Escolha uma planilha</option>}
          {sheetNames.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}

import type { Theme, WindowMode } from '../types';
import { ThemeToggle } from './ThemeToggle';

interface Props {
  mode: WindowMode;
  theme: Theme;
  onTheme: (t: Theme) => void;
  onToggleMode: () => void;
}

export function TitleBar({ mode, theme, onTheme, onToggleMode }: Props) {
  const overlay = mode === 'overlay';
  const ghostBtn =
    'no-drag rounded-md border border-line bg-canvas px-3 py-1 text-xs text-fg transition-colors hover:bg-line';

  return (
    <header
      className={`drag flex shrink-0 items-center justify-between border-b border-line bg-surface px-3 ${
        overlay ? 'h-10' : 'h-12'
      }`}
    >
      {overlay ? (
        <button onClick={onToggleMode} className={ghostBtn}>
          Expandir
        </button>
      ) : (
        <span className="text-sm font-semibold">NF Automática</span>
      )}

      <div className="flex items-center gap-2">
        <ThemeToggle theme={theme} onChange={onTheme} compact={overlay} />
        {!overlay && (
          <button onClick={onToggleMode} className={ghostBtn}>
            Modo Sobreposição
          </button>
        )}
        <button
          onClick={() => window.api.closeWindow()}
          title="Fechar"
          className="no-drag flex h-7 w-7 items-center justify-center rounded-md bg-danger text-white transition-colors hover:bg-danger-hover"
        >
          ✕
        </button>
      </div>
    </header>
  );
}

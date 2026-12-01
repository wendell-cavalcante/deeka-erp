import type { Theme } from '../types';

interface Props {
  theme: Theme;
  onChange: (t: Theme) => void;
  compact?: boolean;
}

export function ThemeToggle({ theme, onChange, compact }: Props) {
  const option = (t: Theme, label: string, icon: string) => (
    <button
      onClick={() => onChange(t)}
      title={label}
      className={`rounded-md px-2 py-1 text-xs transition-colors ${
        theme === t ? 'bg-line text-fg' : 'text-muted hover:text-fg'
      }`}
    >
      {icon}
      {!compact && <span className="ml-1">{label}</span>}
    </button>
  );
  return (
    <div className="no-drag flex rounded-lg border border-line bg-canvas p-0.5">
      {option('light', 'Claro', '☀')}
      {option('dark', 'Escuro', '☾')}
    </div>
  );
}

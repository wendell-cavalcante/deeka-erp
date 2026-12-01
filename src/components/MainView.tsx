import { useState } from 'react';
import type { NfItem } from '../types';
import { Tabs } from './Tabs';
import { FileSelector } from './FileSelector';
import { ItemsTable } from './ItemsTable';
import { Controls, progressMessage } from './Controls';

interface Props {
  fileName: string | null;
  sheetNames: string[];
  sheet: string;
  items: NfItem[];
  running: boolean;
  paused: boolean;
  error: string | null;
  onPick: () => void;
  onSheet: (name: string) => void;
  onPlay: () => void;
  onPause: () => void;
}

export function MainView(p: Props) {
  const [tab, setTab] = useState('Lançar NF');
  const total = p.items.length;
  const done = p.items.filter((i) => i.status === 'done').length;

  return (
    <>
      <Tabs active={tab} onChange={setTab} />

      {tab === 'Lançar NF' ? (
        <main className="flex min-h-0 flex-1 flex-col gap-3 p-4">
          <FileSelector
            fileName={p.fileName}
            sheetNames={p.sheetNames}
            sheet={p.sheet}
            disabled={p.running}
            onPick={p.onPick}
            onSheet={p.onSheet}
          />
          <ItemsTable items={p.items} />
        </main>
      ) : (
        <main className="flex flex-1 items-center justify-center text-sm text-muted">
          Novas automações aparecerão aqui.
        </main>
      )}

      <footer className="flex shrink-0 items-center gap-4 border-t border-line bg-surface px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 text-sm">{p.error ?? progressMessage(done, total)}</div>
          <div className="h-1.5 overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-danger transition-all"
              style={{ width: total ? `${(done / total) * 100}%` : '0%' }}
            />
          </div>
        </div>
        <div className="w-64">
          <Controls
            running={p.running}
            paused={p.paused}
            canPlay={total > 0}
            onPlay={p.onPlay}
            onPause={p.onPause}
          />
        </div>
      </footer>
    </>
  );
}

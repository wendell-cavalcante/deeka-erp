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
  onReset: () => void;
  startAt: number;
  onStartAt: (n: number) => void;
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
        <main key={tab} className="flex min-h-0 flex-1 animate-fade-in flex-col gap-3 p-4">
          <FileSelector
            fileName={p.fileName}
            sheetNames={p.sheetNames}
            sheet={p.sheet}
            disabled={p.running}
            onPick={p.onPick}
            canReset={!p.running && p.items.some((i) => i.status !== 'waiting')}
            onReset={p.onReset}
            startAt={p.startAt}
            total={total}
            onStartAt={p.onStartAt}
            onSheet={p.onSheet}
          />
          <ItemsTable
            items={p.items}
            startAt={p.startAt}
            onPickStart={p.running ? undefined : p.onStartAt}
            emptyMessage={
              p.fileName
                ? 'Nenhum item encontrado neste arquivo (planilha: código na coluna C e quantidade maior que 0, a partir da linha 4; PDF: linhas com Código Loja e Pedido).'
                : 'Escolha uma planilha Excel ou um PDF para carregar os itens.'
            }
          />
        </main>
      ) : (
        <main key={tab} className="flex flex-1 animate-fade-in items-center justify-center text-sm text-muted">
          Novas automações aparecerão aqui.
        </main>
      )}

      <footer className="flex shrink-0 items-center gap-4 border-t border-line bg-surface px-4 py-3">
        <div className="min-w-0 flex-1">
          <div
            className={`mb-2 text-sm ${p.error ? 'max-h-12 select-text overflow-auto text-xs leading-snug' : 'truncate'}`}
            title={p.error ?? undefined}
          >{p.error ?? progressMessage(done, total) + (p.running && !p.paused ? ' · Esc para parar' : total > 0 ? ' · F1 para iniciar' : '')}</div>
          <div className="h-1.5 overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-danger transition-[width] duration-500 ease-out"
              style={{ width: total ? `${(done / total) * 100}%` : '0%' }}
            />
          </div>
        </div>
        <span className="h-10 w-px bg-line" />
        <div className="w-72">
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

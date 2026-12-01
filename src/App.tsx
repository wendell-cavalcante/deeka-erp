import { useCallback, useEffect, useState } from 'react';
import type { NfItem, Theme, WindowMode } from './types';
import { TitleBar } from './components/TitleBar';
import { MainView } from './components/MainView';
import { OverlayView } from './components/OverlayView';

export default function App() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('theme') as Theme) ?? 'dark');
  const [mode, setMode] = useState<WindowMode>('main');

  const [filePath, setFilePath] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [sheet, setSheet] = useState('');
  const [items, setItems] = useState<NfItem[]>([]);

  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Tema
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('theme', theme);
  }, [theme]);

  // Eventos do main process
  useEffect(() => {
    const offProgress = window.api.onProgress(({ index, status }) =>
      setItems((prev) => prev.map((it, i) => (i === index ? { ...it, status } : it))),
    );
    const offFinished = window.api.onFinished(() => {
      setRunning(false);
      setPaused(false);
    });
    const offError = window.api.onError((msg) => setError(msg));
    return () => {
      offProgress();
      offFinished();
      offError();
    };
  }, []);

  // Carrega itens ao trocar arquivo/aba
  useEffect(() => {
    if (!filePath || !sheet) return;
    setError(null);
    window.api
      .readSheet(filePath, sheet)
      .then(setItems)
      .catch((e: Error) => {
        setItems([]);
        setError('Não foi possível ler a planilha.');
        console.error(e);
      });
  }, [filePath, sheet]);

  const pickFile = useCallback(async () => {
    const wb = await window.api.openExcel();
    if (!wb) return;
    setFilePath(wb.filePath);
    setFileName(wb.fileName);
    setSheetNames(wb.sheetNames);
    setSheet(wb.sheetNames[0] ?? '');
  }, []);

  const toggleMode = () => {
    const next: WindowMode = mode === 'main' ? 'overlay' : 'main';
    setMode(next);
    void window.api.setWindowMode(next);
  };

  const play = () => {
    setError(null);
    if (running && paused) {
      setPaused(false);
      void window.api.start(items); // retomar
      return;
    }
    const allDone = items.length > 0 && items.every((i) => i.status === 'done');
    const list = allDone ? items.map((i) => ({ ...i, status: 'waiting' as const })) : items;
    setItems(list);
    setRunning(true);
    void window.api.start(list);
  };

  const pause = () => {
    window.api.pause();
    setPaused(true);
  };

  return (
    <div className="flex h-full flex-col border border-line bg-canvas text-fg">
      <TitleBar mode={mode} theme={theme} onTheme={setTheme} onToggleMode={toggleMode} />
      {mode === 'main' ? (
        <MainView
          fileName={fileName}
          sheetNames={sheetNames}
          sheet={sheet}
          items={items}
          running={running}
          paused={paused}
          error={error}
          onPick={pickFile}
          onSheet={setSheet}
          onPlay={play}
          onPause={pause}
        />
      ) : (
        <OverlayView items={items} running={running} paused={paused} error={error} onPlay={play} onPause={pause} />
      )}
    </div>
  );
}

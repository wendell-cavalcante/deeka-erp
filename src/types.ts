export type ItemStatus = 'waiting' | 'typing' | 'done';
export type WindowMode = 'main' | 'overlay';
export type Theme = 'light' | 'dark';

export interface NfItem {
  code: string;
  quantity: number;
  status: ItemStatus;
}

export interface OpenedWorkbook {
  filePath: string;
  fileName: string;
  sheetNames: string[];
}

export interface ProgressEvent {
  index: number;
  status: ItemStatus;
  done: number;
  total: number;
}

export interface Api {
  openExcel(): Promise<OpenedWorkbook | null>;
  readSheet(filePath: string, sheetName: string): Promise<NfItem[]>;
  setWindowMode(mode: WindowMode): Promise<void>;
  closeWindow(): void;
  start(items: NfItem[]): Promise<void>;
  pause(): void;
  onProgress(cb: (e: ProgressEvent) => void): () => void;
  onFinished(cb: () => void): () => void;
  onError(cb: (message: string) => void): () => void;
}

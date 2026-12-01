import { contextBridge, ipcRenderer } from 'electron';
import type { Api } from './types';

const subscribe = <T,>(channel: string, cb: (payload: T) => void) => {
  const handler = (_e: unknown, payload: T) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
};

const api: Api = {
  openExcel: () => ipcRenderer.invoke('excel:open'),
  readSheet: (filePath, sheetName) => ipcRenderer.invoke('excel:read', filePath, sheetName),
  setWindowMode: (mode) => ipcRenderer.invoke('win:mode', mode),
  closeWindow: () => ipcRenderer.send('win:close'),
  start: (items) => ipcRenderer.invoke('automation:start', items),
  pause: () => ipcRenderer.send('automation:pause'),
  onProgress: (cb) => subscribe('automation:progress', cb),
  onFinished: (cb) => subscribe('automation:finished', cb),
  onError: (cb) => subscribe('automation:error', cb),
};

contextBridge.exposeInMainWorld('api', api);

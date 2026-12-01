import { app, BrowserWindow, dialog, ipcMain, screen } from 'electron';
import path from 'node:path';
import started from 'electron-squirrel-startup';
import { readItems, readSheetNames } from './excel';
import { NfAutomation } from './automation';
import type { OpenedWorkbook, NfItem, WindowMode } from './types';

if (started) app.quit();

const MAIN_SIZE = { width: 720, height: 540 };
const OVERLAY_SIZE = { width: 310, height: 135 };
const OVERLAY_MARGIN = 16;

let mainWindow: BrowserWindow | null = null;
const automation = new NfAutomation(() => mainWindow);

function createWindow() {
  mainWindow = new BrowserWindow({
    ...MAIN_SIZE,
    minWidth: 640,
    minHeight: 480,
    frame: false,
    center: true,
    alwaysOnTop: false,
    backgroundColor: '#121212',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
  }
  mainWindow.on('closed', () => {
    automation.stop();
    mainWindow = null;
  });
}

function applyWindowMode(mode: WindowMode) {
  const win = mainWindow;
  if (!win) return;

  if (mode === 'overlay') {
    win.setMinimumSize(OVERLAY_SIZE.width, OVERLAY_SIZE.height);
    win.setSize(OVERLAY_SIZE.width, OVERLAY_SIZE.height);
    const { workArea } = screen.getDisplayMatching(win.getBounds());
    win.setPosition(workArea.x + workArea.width - OVERLAY_SIZE.width - OVERLAY_MARGIN, workArea.y + OVERLAY_MARGIN);
    win.setAlwaysOnTop(true, 'screen-saver');
  } else {
    win.setAlwaysOnTop(false);
    win.setMinimumSize(640, 480);
    win.setSize(MAIN_SIZE.width, MAIN_SIZE.height);
    win.center();
  }
}

// ===== IPC =====
ipcMain.handle('excel:open', async (): Promise<OpenedWorkbook | null> => {
  const opts = {
    properties: ['openFile' as const],
    filters: [{ name: 'Planilhas Excel', extensions: ['xlsm', 'xlsx'] }],
  };
  const result = mainWindow ? await dialog.showOpenDialog(mainWindow, opts) : await dialog.showOpenDialog(opts);
  if (result.canceled || !result.filePaths[0]) return null;
  const filePath = result.filePaths[0];
  return { filePath, fileName: path.basename(filePath), sheetNames: readSheetNames(filePath) };
});

ipcMain.handle('excel:read', (_e, filePath: string, sheetName: string): NfItem[] => readItems(filePath, sheetName));
ipcMain.handle('win:mode', (_e, mode: WindowMode) => applyWindowMode(mode));
ipcMain.on('win:close', () => mainWindow?.close());
ipcMain.handle('automation:start', (_e, items: NfItem[]) => {
  void automation.start(items); // não bloqueia o invoke; progresso vai por eventos
});
ipcMain.on('automation:pause', () => automation.pause());

app.on('ready', createWindow);
app.on('before-quit', () => automation.dispose());
app.on('window-all-closed', () => app.quit());

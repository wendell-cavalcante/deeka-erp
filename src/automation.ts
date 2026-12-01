import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import type { BrowserWindow } from 'electron';
import type { NfItem, ProgressEvent } from './types';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ===== Tempos ajustáveis (ms) =====
const DELAY_FOCUS = 1000; // após devolver o foco ao NotWin
const DELAY_AFTER_CODE = 350; // NotWin carregar o produto
const DELAY_BETWEEN_KEYS = 60; // entre Enters / setas
const DELAY_AFTER_ITEM = 120;
const ENTERS_AFTER_LOAD = 8; // 1 + 8 = 9 Enters até Quantidade
const LEFTS_TO_CODE = 9;

const PS_BOOT =
  "$sh = New-Object -ComObject WScript.Shell; [Console]::Out.WriteLine('READY'); " +
  'while (($l = [Console]::In.ReadLine()) -ne $null) { try { Invoke-Expression $l | Out-Null } catch {}; [Console]::Out.WriteLine(\'OK\') }';

/** Teclado via processo PowerShell persistente (sem módulos nativos). */
class PowerShellKeyboard {
  private proc: ChildProcessWithoutNullStreams;
  private buffer = '';
  private waiters: Array<() => void> = [];
  private readyPromise: Promise<void>;

  constructor() {
    this.proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS_BOOT], { windowsHide: true });
    let resolveReady!: () => void;
    this.readyPromise = new Promise((r) => (resolveReady = r));
    this.proc.stdout.on('data', (chunk: Buffer) => {
      this.buffer += chunk.toString();
      const lines = this.buffer.split(/\r?\n/);
      this.buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (line === 'READY') resolveReady();
        else if (line === 'OK') this.waiters.shift()?.();
      }
    });
  }

  ready() {
    return this.readyPromise;
  }

  private run(cmd: string) {
    return new Promise<void>((resolve) => {
      this.waiters.push(resolve);
      this.proc.stdin.write(cmd + '\n');
    });
  }

  private sendKeys(keys: string) {
    return this.run(`$sh.SendKeys('${keys.replace(/'/g, "''")}')`);
  }

  activate(title: string) {
    return this.run(`$null = $sh.AppActivate('${title.replace(/'/g, "''")}')`);
  }

  typeText(text: string) {
    return this.sendKeys(text.replace(/[+^%~(){}[\]]/g, '{$&}')); // escapa chars especiais do SendKeys
  }

  async press(key: 'ENTER' | 'DOWN' | 'LEFT', times = 1) {
    for (let i = 0; i < times; i++) {
      await this.sendKeys(`{${key}}`);
      await sleep(DELAY_BETWEEN_KEYS);
    }
  }

  dispose() {
    this.proc.kill();
  }
}

export class NfAutomation {
  private kb: PowerShellKeyboard | null = null;
  private isRunning = false;
  private isPaused = false;
  private stopRequested = false;

  constructor(private getWindow: () => BrowserWindow | null) {}

  private send(channel: string, payload?: unknown) {
    const win = this.getWindow();
    if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
  }

  private async focusNotWin() {
    await this.kb!.activate('NotWin');
    await sleep(DELAY_FOCUS);
  }

  /** Ponto de parada entre itens. Retorna false se foi cancelado. */
  private async checkpoint(): Promise<boolean> {
    let wasPaused = false;
    while (this.isPaused && !this.stopRequested) {
      wasPaused = true;
      await sleep(80);
    }
    if (this.stopRequested) return false;
    if (wasPaused) await this.focusNotWin(); // retomar: devolve foco ao NotWin
    return true;
  }

  async start(items: NfItem[]) {
    if (this.isRunning) {
      this.isPaused = false; // retomar
      return;
    }
    if (process.platform !== 'win32') {
      this.send('automation:error', 'A digitação automática só funciona no Windows.');
      return;
    }

    this.isRunning = true;
    this.isPaused = false;
    this.stopRequested = false;

    const total = items.length;
    let done = items.filter((i) => i.status === 'done').length;
    const queue = items.map((_, i) => i).filter((i) => items[i].status !== 'done');

    try {
      this.kb ??= new PowerShellKeyboard();
      await this.kb.ready();
      await this.focusNotWin();

      for (let q = 0; q < queue.length; q++) {
        if (!(await this.checkpoint())) break;

        const index = queue[q];
        const { code, quantity } = items[index];
        const isLast = q === queue.length - 1;
        const emit = (status: ProgressEvent['status']) => this.send('automation:progress', { index, status, done, total });

        emit('typing');
        await this.kb.typeText(code);
        await this.kb.press('ENTER', 1);
        await sleep(DELAY_AFTER_CODE);
        await this.kb.press('ENTER', ENTERS_AFTER_LOAD);
        await this.kb.typeText(String(quantity).replace('.', ','));
        await this.kb.press('ENTER', 1);

        if (!isLast) {
          await this.kb.press('DOWN', 1);
          await this.kb.press('LEFT', LEFTS_TO_CODE);
        }
        await sleep(DELAY_AFTER_ITEM);

        done++;
        emit('done');
      }
    } catch (err) {
      this.send('automation:error', err instanceof Error ? err.message : String(err));
    } finally {
      this.isRunning = false;
      this.isPaused = false;
      this.send('automation:finished');
    }
  }

  pause() {
    if (this.isRunning) this.isPaused = true;
  }

  stop() {
    this.stopRequested = true;
    this.isPaused = false;
  }

  dispose() {
    this.stop();
    this.kb?.dispose();
    this.kb = null;
  }
}

import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { globalShortcut, type BrowserWindow } from 'electron';
import type { NfItem, ProgressEvent } from './types';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ===== Ajustes (ms / quantidades) =====
const DELAY_FOCUS = 1000; // após devolver o foco ao NotWin
const DELAY_AFTER_CODE = 350; // NotWin carregar o produto (depois da 1ª seta para a direita)
const DELAY_BETWEEN_KEYS = 60; // entre uma seta e outra
const DELAY_AFTER_ITEM = 200;
const DELAY_BEFORE_ARROW = 200; // pausa entre digitar e apertar a seta
const DELAY_NO_REFOCUS = 300; // espera ao iniciar sem mexer no foco (F1 / modo sobreposição)
const CODE_PREFIX = '-'; // sinal digitado junto (sem espaço) antes do código

// Colunas entre Código e Quantidade: Descrição, NCM/SH, CEST, Cód.Benefício, CST, CFOP, Grp, Unid → 8 colunas
const RIGHTS_TO_QTY = 9; // setas → do Código até a Quantidade
const LEFTS_TO_CODE = 9; // setas ← da Quantidade até o Código (na linha de baixo)

// ===== Detecção de "setas travadas" =====
// Compara um print da janela do NotWin antes e depois da seta. Se quase nada mudou, o cursor não andou.
const WAIT_AFTER_ARROW = 180; // ms para a tela redesenhar depois da seta
const MIN_CHANGED_PIXELS = 100; // menos pixels diferentes que isso = cursor parado (o piscar do cursor muda ~20)
const STUCK_TIMEOUT_MS = 5000; // tempo máximo (5 segundos) insistindo na seta antes de pausar
const RETRY_INTERVAL_MS = 250; // intervalo entre tentativas enquanto estiver travado

type Key = 'RIGHT' | 'LEFT' | 'DOWN';

// Setas enviadas como teclas "estendidas", iguais às do teclado físico: [código virtual, scan code]
const ARROWS: Record<Key, [number, number]> = { RIGHT: [39, 77], LEFT: [37, 75], DOWN: [40, 80] };

class StuckError extends Error {
  constructor(public where: string) {
    super(`Setas travadas (${where})`);
  }
}

// Script do PowerShell persistente (enviado em Base64: sem problemas de aspas).
const PS_BOOT = `
$sh = New-Object -ComObject WScript.Shell
$sig = @'
[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
'@
Add-Type -MemberDefinition $sig -Name K -Namespace W
$cs = @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
namespace W {
  public static class Cap {
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    public static byte[] Grab() {
      try {
        RECT r;
        GetWindowRect(GetForegroundWindow(), out r);
        int w = Math.Max(1, r.Right - r.Left);
        int h = Math.Max(1, r.Bottom - r.Top);
        using (Bitmap bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
          using (Graphics g = Graphics.FromImage(bmp)) { g.CopyFromScreen(r.Left, r.Top, 0, 0, new Size(w, h)); }
          BitmapData d = bmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
          byte[] bytes = new byte[d.Stride * h];
          Marshal.Copy(d.Scan0, bytes, 0, bytes.Length);
          bmp.UnlockBits(d);
          return bytes;
        }
      } catch { return new byte[0]; }
    }
    public static int Diff(byte[] a, byte[] b) {
      if (a.Length == 0 || a.Length != b.Length) return int.MaxValue;
      int n = 0;
      for (int i = 0; i + 2 < a.Length; i += 4) { if (a[i] != b[i] || a[i + 1] != b[i + 1] || a[i + 2] != b[i + 2]) n++; }
      return n;
    }
  }
}
'@
try { Add-Type -TypeDefinition $cs -ReferencedAssemblies System.Drawing } catch {}
function PressDiff($vk, $scan, $wait) {
  $a = [W.Cap]::Grab()
  [W.K]::keybd_event($vk, $scan, 1, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 15
  [W.K]::keybd_event($vk, $scan, 3, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds $wait
  [W.Cap]::Diff($a, [W.Cap]::Grab())
}
[Console]::Out.WriteLine('READY')
while (($l = [Console]::In.ReadLine()) -ne $null) {
  try { $o = Invoke-Expression $l; if ($null -ne $o) { [Console]::Out.WriteLine((($o | Out-String).Trim())) } } catch {}
  [Console]::Out.WriteLine('OK')
}
`;

/** Teclado via processo PowerShell persistente (sem módulos nativos). */
class PowerShellKeyboard {
  private proc: ChildProcessWithoutNullStreams;
  private buffer = '';
  private collected: string[] = [];
  private waiters: Array<(out: string) => void> = [];
  private readyPromise: Promise<void>;

  constructor() {
    const encoded = Buffer.from(PS_BOOT, 'utf16le').toString('base64');
    this.proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      windowsHide: true,
    });
    let resolveReady!: () => void;
    this.readyPromise = new Promise((r) => (resolveReady = r));
    this.proc.stdout.on('data', (chunk: Buffer) => {
      this.buffer += chunk.toString();
      const lines = this.buffer.split(/\r?\n/);
      this.buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (line === 'READY') resolveReady();
        else if (line === 'OK') {
          const out = this.collected.join('\n');
          this.collected = [];
          this.waiters.shift()?.(out);
        } else if (line) this.collected.push(line);
      }
    });
  }

  ready() {
    return this.readyPromise;
  }

  private run(cmd: string) {
    return new Promise<string>((resolve) => {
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

  /** Aperta a seta `times` vezes, sem verificar. */
  async press(key: Key, times = 1) {
    const [vk, scan] = ARROWS[key];
    for (let i = 0; i < times; i++) {
      await this.run(
        `[W.K]::keybd_event(${vk},${scan},1,[UIntPtr]::Zero); Start-Sleep -Milliseconds 15; [W.K]::keybd_event(${vk},${scan},3,[UIntPtr]::Zero)`,
      );
      await sleep(DELAY_BETWEEN_KEYS);
    }
  }

  /** Aperta a seta uma vez e confere se a tela mudou. Retorna false se o cursor parece parado. */
  async pressChecked(key: Key): Promise<boolean> {
    const [vk, scan] = ARROWS[key];
    const out = (await this.run(`PressDiff ${vk} ${scan} ${WAIT_AFTER_ARROW}`)).trim();
    if (out === '') {
      // verificação indisponível (ex.: falha ao compilar o helper): aperta normalmente e segue sem checar
      await this.press(key, 1);
      return true;
    }
    await sleep(DELAY_BETWEEN_KEYS);
    const diff = Number(out);
    return !Number.isFinite(diff) || diff >= MIN_CHANGED_PIXELS;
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
  private stoppedByUser = false;
  private refocus = false; // true = traz o NotWin para frente (AppActivate) antes de digitar

  constructor(private getWindow: () => BrowserWindow | null) {}

  private send(channel: string, payload?: unknown) {
    const win = this.getWindow();
    if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
  }

  private async focusNotWin() {
    if (this.refocus) {
      await this.kb!.activate('NotWin');
      await sleep(DELAY_FOCUS);
    } else {
      // NotWin já está em foco (F1 / modo sobreposição): não mexe no foco, para não fechar a tela de emissão
      await sleep(DELAY_NO_REFOCUS);
    }
  }

  /** Ponto de parada entre itens (o cursor fica sempre no Código da próxima linha). Retorna false se parou. */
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

  /** Aperta a seta `times` vezes; a última é conferida e insistida por até STUCK_TIMEOUT_MS se travar. */
  private async move(kb: PowerShellKeyboard, key: Key, times: number, where: string) {
    if (times > 1) await kb.press(key, times - 1);

    const deadline = Date.now() + STUCK_TIMEOUT_MS;
    while (true) {
      if (this.stopRequested) return;

      // Tenta apertar a seta e verifica se a tela mudou
      if (await kb.pressChecked(key)) return;

      // Se já passou o tempo limite sem conseguir andar, dispara o erro e pausa
      if (Date.now() >= deadline) {
        throw new StuckError(where);
      }

      // Aguarda um pouco antes de tentar apertar a mesma seta novamente
      await sleep(RETRY_INTERVAL_MS);
    }
  }

  private async typeItem(kb: PowerShellKeyboard, code: string, quantity: number) {
    // 1) Código (o cursor já deve estar na coluna Código da linha)
    await kb.typeText(CODE_PREFIX + code);
    await sleep(DELAY_BEFORE_ARROW);

    // 2) Setas → até a coluna Quantidade
    await this.move(kb, 'RIGHT', 1, 'saindo da coluna Código');
    await sleep(DELAY_AFTER_CODE); // NotWin carrega o produto
    await this.move(kb, 'RIGHT', RIGHTS_TO_QTY - 1, 'indo para a coluna Quantidade');

    // 3) Quantidade
    await kb.typeText(String(quantity).replace('.', ','));
    await sleep(DELAY_BEFORE_ARROW);

    // 4) Desce uma linha e volta (←) até a coluna Código
    await this.move(kb, 'DOWN', 1, 'descendo de linha');
    await this.move(kb, 'LEFT', LEFTS_TO_CODE, 'voltando para a coluna Código');
    await sleep(DELAY_AFTER_ITEM);
  }

  async start(items: NfItem[], refocus: boolean) {
    this.refocus = refocus;
    if (this.isRunning) {
      this.isPaused = false; // retomar
      return;
    }
    if (process.platform !== 'win32') {
      this.send('automation:error', 'A digitação automática só funciona no Windows.');
      this.send('automation:finished');
      return;
    }

    this.isRunning = true;
    this.isPaused = false;
    this.stopRequested = false;
    this.stoppedByUser = false;

    // Esc para parar: só fica ativo enquanto a automação roda
    globalShortcut.register('Escape', () => this.stop());

    const total = items.length;
    let done = items.filter((i) => i.status === 'done').length;
    const queue = items.map((_, i) => i).filter((i) => items[i].status !== 'done');

    try {
      this.kb ??= new PowerShellKeyboard();
      const kb = this.kb;
      await kb.ready();
      await this.focusNotWin();

      let q = 0;
      while (q < queue.length) {
        if (!(await this.checkpoint())) break;

        const index = queue[q];
        const { code, quantity } = items[index];
        const emit = (status: ProgressEvent['status']) => this.send('automation:progress', { index, status, done, total });

        emit('typing');
        try {
          await this.typeItem(kb, code, quantity);
        } catch (err) {
          if (err instanceof StuckError) {
            // Pausa na hora. Ao retomar (Play/F1), o mesmo item é refeito do começo.
            emit('waiting');
            this.isPaused = true;
            this.send(
              'automation:stuck',
              `Setas travadas (${err.where}). Pausado: deixe o cursor no Código da linha (apague o que foi digitado) e aperte Play ou F1.`,
            );
            continue;
          }
          throw err;
        }

        done++;
        q++;
        emit('done');
      }
    } catch (err) {
      this.send('automation:error', err instanceof Error ? err.message : String(err));
    } finally {
      globalShortcut.unregister('Escape');
      this.isRunning = false;
      this.isPaused = false;
      if (this.stoppedByUser) this.send('automation:stopped');
      this.send('automation:finished');
    }
  }

  pause() {
    if (this.isRunning) this.isPaused = true;
  }

  stop() {
    this.stopRequested = true;
    if (this.isRunning) this.stoppedByUser = true;
    this.isPaused = false;
  }

  dispose() {
    this.stop();
    this.kb?.dispose();
    this.kb = null;
  }
}
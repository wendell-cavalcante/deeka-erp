import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { globalShortcut, type BrowserWindow } from 'electron';
import type { NfItem, ProgressEvent } from './types';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ===== Ajustes (ms / quantidades) =====
const DELAY_FOCUS = 500; // após devolver o foco ao NotWin
const DELAY_AFTER_TYPING = 300; // espera depois de digitar o Código Loja e depois de digitar a Quantidade
const DELAY_AFTER_CODE = 200; // (só se VERIFY_MOVES = false) NotWin carregar o produto
const DELAY_BETWEEN_KEYS = 15; // entre uma seta e outra
const DELAY_AFTER_ITEM = 80;
const DELAY_NO_REFOCUS = 150; // espera ao iniciar sem mexer no foco (F1 / modo sobreposição)
const CODE_PREFIX = '-'; // sinal digitado junto (sem espaço) antes do código

// Colunas entre Código e Quantidade: Descrição, NCM/SH, CEST, Cód.Benefício, CST, CFOP, Grp, Unid → 8 colunas
const RIGHTS_TO_QTY = 9; // setas → do Código até a Quantidade
const LEFTS_TO_CODE = 9; // setas ← da Quantidade até o Código (na linha de baixo)

// ===== Proteção contra travadas do NotWin =====
// 1) Antes de cada tecla, espera o NotWin "responder" (ele não pode estar ocupado/travado).
// 2) Depois de cada seta, confere no print da tela que o cursor realmente andou; se a tecla se perdeu, repete.
// 3) Se mesmo assim não der (ou o NotWin ficar travado demais), pausa na hora.
const VERIFY_MOVES = true; // false = só espera o NotWin responder (mais rápido, mas sem conferir o movimento)
const WAIT_AFTER_ARROW = 40; // ms para a tela redesenhar depois da seta
const MIN_CHANGED_PIXELS = 100; // menos pixels diferentes que isso = cursor parado (o piscar do cursor muda ~20)
const MAX_RETRIES = 2; // quantas vezes repete uma seta que não andou
const LATE_KEY_WAIT = 150; // antes de repetir, espera mais um pouco (o NotWin pode só ter atrasado)
const RESPONSIVE_STREAK = 2; // quantas respostas seguidas do NotWin contam como "livre"
const MAX_FREEZE_MS = 30000; // acima disso, considera travado e pausa
const SETTLE_MAX_MS = 1500; // máximo esperando a tela "assentar" depois de carregar o produto / descer de linha

type Key = 'RIGHT' | 'LEFT' | 'DOWN' | 'UP';
const VK: Record<Key, number> = { RIGHT: 39, LEFT: 37, DOWN: 40, UP: 38 };

class StuckError extends Error {
  constructor(public where: string) {
    super(`Travou (${where})`);
  }
}

// Script do PowerShell persistente (enviado em Base64: sem problemas de aspas).
// Tudo é enviado por keybd_event (teclado "de verdade"): nada de SendKeys, que mexia no Num Lock.
// Mesmo assim o estado do Num Lock é conferido depois de cada tecla e restaurado se mudar.
const PS_BOOT = `
$sh = New-Object -ComObject WScript.Shell
$cs = @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
namespace W {
  public static class Nt {
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
    [DllImport("user32.dll")] static extern short VkKeyScan(char ch);
    [DllImport("user32.dll")] static extern uint MapVirtualKey(uint code, uint type);
    [DllImport("user32.dll")] static extern short GetKeyState(int vk);
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr h, uint msg, IntPtr w, IntPtr l, uint flags, uint timeout, out IntPtr result);

    // Aperta e solta uma tecla. ext = true para setas (tecla "estendida", igual ao teclado físico)
    public static void Tap(byte vk, bool ext) {
      byte scan = (byte)MapVirtualKey(vk, 0);
      uint f = ext ? 1u : 0u;
      keybd_event(vk, scan, f, UIntPtr.Zero);
      System.Threading.Thread.Sleep(5);
      keybd_event(vk, scan, f | 2u, UIntPtr.Zero);
    }

    // Digita o texto tecla por tecla (fileira de números do teclado, não o teclado numérico)
    public static void TypeText(string s) {
      foreach (char c in s) {
        short k = VkKeyScan(c);
        if (k == -1) continue;
        byte vk = (byte)(k & 0xFF);
        bool shift = ((k >> 8) & 1) != 0;
        if (shift) keybd_event(0x10, 0x2A, 0, UIntPtr.Zero);
        Tap(vk, false);
        if (shift) keybd_event(0x10, 0x2A, 2, UIntPtr.Zero);
        System.Threading.Thread.Sleep(10);
      }
    }

    // true = o NotWin está processando mensagens (não está ocupado/travado agora)
    public static bool Responsive() {
      IntPtr h = GetForegroundWindow();
      if (h == IntPtr.Zero) return true;
      IntPtr res;
      IntPtr r = SendMessageTimeout(h, 0, IntPtr.Zero, IntPtr.Zero, 2, 50, out res);
      return r != IntPtr.Zero;
    }

    public static bool NumLockOn() { return (GetKeyState(0x90) & 1) != 0; }
    public static void ToggleNumLock() { Tap(0x90, true); }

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
      if (a == null || b == null || a.Length == 0 || a.Length != b.Length) return int.MaxValue;
      int n = 0;
      for (int i = 0; i + 2 < a.Length; i += 4) { if (a[i] != b[i] || a[i + 1] != b[i + 1] || a[i + 2] != b[i + 2]) n++; }
      return n;
    }
  }
}
'@
$global:nterr = ''
try { Add-Type -TypeDefinition $cs -ReferencedAssemblies System.Drawing -ErrorAction Stop } catch { $global:nterr = $_.Exception.Message }
function NtOk { if ($global:nterr -eq '') { 'OK' } else { $global:nterr } }
function NtNumBase { $global:num0 = [W.Nt]::NumLockOn() }
function NtNumFix { if ([W.Nt]::NumLockOn() -ne $global:num0) { [W.Nt]::ToggleNumLock() } }
function NtType($t) { [W.Nt]::TypeText($t); NtNumFix }
function NtTap($vk) { [W.Nt]::Tap($vk, $true); NtNumFix }
function NtSnap { $global:f = [W.Nt]::Grab() }
function NtKey($vk, $wait) { [W.Nt]::Tap($vk, $true); Start-Sleep -Milliseconds $wait; $n = [W.Nt]::Grab(); $d = [W.Nt]::Diff($global:f, $n); $global:f = $n; NtNumFix; $d }
function NtSnapDiff { $n = [W.Nt]::Grab(); $d = [W.Nt]::Diff($global:f, $n); $global:f = $n; $d }
function NtResp { [W.Nt]::Responsive() }
[Console]::Out.WriteLine('READY')
while (($l = [Console]::In.ReadLine()) -ne $null) {
  try { $o = Invoke-Expression $l; if ($null -ne $o) { [Console]::Out.WriteLine((($o | Out-String).Trim())) } } catch {}
  [Console]::Out.WriteLine('__NT_END__')
}
`;

/** Teclado via processo PowerShell persistente (sem módulos nativos). */
export class PowerShellKeyboard {
  private proc: ChildProcessWithoutNullStreams;
  private buffer = '';
  private collected: string[] = [];
  private waiters: Array<(out: string) => void> = [];
  private readyPromise: Promise<void>;
  private errText = '';
  dead = false;

  constructor() {
    const encoded = Buffer.from(PS_BOOT, 'utf16le').toString('base64');
    this.proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      windowsHide: true,
    });
    let resolveReady!: () => void;
    let rejectReady!: (e: Error) => void;
    this.readyPromise = new Promise((res, rej) => {
      resolveReady = res;
      rejectReady = rej;
    });
    this.proc.stderr.on('data', (c: Buffer) => {
      this.errText = (this.errText + c.toString()).slice(-400);
    });
    this.proc.on('error', (e) => {
      this.dead = true;
      rejectReady(e);
    });
    this.proc.on('exit', () => {
      this.dead = true;
      rejectReady(new Error(`O PowerShell fechou. ${this.errText}`.trim()));
      for (const w of this.waiters.splice(0)) w(''); // não deixa nada esperando para sempre
    });
    this.proc.stdout.on('data', (chunk: Buffer) => {
      this.buffer += chunk.toString();
      const lines = this.buffer.split(/\r?\n/);
      this.buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (line === 'READY') {
          this.collected = []; // descarta qualquer texto solto que veio antes
          resolveReady();
        } else if (line === '__NT_END__') {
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

  lastError() {
    return this.errText.trim();
  }

  private run(cmd: string) {
    return new Promise<string>((resolve) => {
      this.waiters.push(resolve);
      this.proc.stdin.write(cmd + '\n');
    });
  }

  /** 'OK' se o helper do teclado compilou; senão, a mensagem de erro. */
  async status() {
    return (await this.run('NtOk')).trim();
  }

  activate(title: string) {
    return this.run(`$null = $sh.AppActivate('${title.replace(/'/g, "''")}')`);
  }

  async typeText(text: string) {
    await this.run(`NtType '${text.replace(/'/g, "''")}'`);
  }

  async tap(key: Key) {
    await this.run(`NtTap ${VK[key]}`);
  }

  /** Aperta a seta, espera a tela redesenhar e devolve quantos pixels mudaram desde o último print. */
  async keyDiff(key: Key): Promise<number> {
    const out = (await this.run(`NtKey ${VK[key]} ${WAIT_AFTER_ARROW}`)).trim();
    const n = Number(out);
    return out !== '' && Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER; // sem leitura: não bloqueia
  }

  async snap() {
    await this.run('NtSnap');
  }

  async snapDiff(): Promise<number> {
    const out = (await this.run('NtSnapDiff')).trim();
    const n = Number(out);
    return out !== '' && Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
  }

  async responsive(): Promise<boolean> {
    return (await this.run('NtResp')).trim() !== 'False';
  }

  numBase() {
    return this.run('NtNumBase');
  }

  numFix() {
    return this.run('NtNumFix');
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
      await sleep(50);
    }
    if (this.stopRequested) return false;
    if (wasPaused) await this.focusNotWin(); // retomar: devolve foco ao NotWin
    return true;
  }

  // ---------- proteção contra travadas ----------

  /** Espera o NotWin ficar livre (respondendo de forma estável). Se travar demais ou o Esc for apertado, lança StuckError. */
  private async waitResponsive(): Promise<void> {
    const kb = this.kb!;
    const t0 = Date.now();
    let streak = 0;
    while (streak < RESPONSIVE_STREAK) {
      if (this.stopRequested) throw new StuckError('interrompido pelo Esc');
      if (await kb.responsive()) {
        streak++;
        if (streak < RESPONSIVE_STREAK) await sleep(10);
      } else {
        streak = 0;
        if (Date.now() - t0 > MAX_FREEZE_MS) {
          throw new StuckError(`NotWin sem resposta há mais de ${Math.round(MAX_FREEZE_MS / 1000)} s`);
        }
        await sleep(30);
      }
    }
  }

  /** Espera a tela parar de mudar (produto carregando, linha sendo gravada...). */
  private async settle(): Promise<void> {
    const kb = this.kb!;
    if (!VERIFY_MOVES) {
      await sleep(DELAY_AFTER_CODE);
      return this.waitResponsive();
    }
    const t0 = Date.now();
    let calm = 0;
    while (calm < 2 && Date.now() - t0 < SETTLE_MAX_MS) {
      await sleep(30);
      calm = (await kb.snapDiff()) < MIN_CHANGED_PIXELS ? calm + 1 : 0;
    }
    await this.waitResponsive();
  }

  /** Uma tecla: espera o NotWin livre, aperta e confere se o cursor andou. Retorna false se a tecla parece ter se perdido. */
  private async pressVerified(key: Key): Promise<boolean> {
    const kb = this.kb!;
    await this.waitResponsive();
    if (!VERIFY_MOVES) {
      await kb.tap(key);
      return true;
    }
    if ((await kb.keyDiff(key)) >= MIN_CHANGED_PIXELS) return true;

    // Sem mudança: o NotWin pode só ter atrasado. Espera ele responder e confere de novo antes de repetir a tecla.
    await this.waitResponsive();
    await sleep(LATE_KEY_WAIT);
    return (await kb.snapDiff()) >= MIN_CHANGED_PIXELS;
  }

  /** Aperta a seta `times` vezes, uma a uma, repetindo as que se perderem. Se não der, lança StuckError. */
  private async move(key: Key, times: number, where: string, settleAfterFirst = false) {
    for (let i = 0; i < times; i++) {
      let ok = false;
      for (let attempt = 0; attempt <= MAX_RETRIES && !ok; attempt++) ok = await this.pressVerified(key);
      if (!ok) throw new StuckError(`${where}, seta ${i + 1} de ${times}`);
      if (i === 0 && settleAfterFirst) await this.settle();
      else await sleep(DELAY_BETWEEN_KEYS);
    }
  }

  /** Digita somente o código. O cursor começa e termina na coluna Código da linha seguinte. */
  private async typeCode(code: string) {
    const kb = this.kb!;

    await this.waitResponsive();
    await kb.typeText(CODE_PREFIX + code);
    await sleep(DELAY_AFTER_TYPING);
    await this.waitResponsive();
    await kb.snap();

    // Desce uma linha para preencher o próximo código.
    await this.move('DOWN', 1, 'descendo após digitar o código', true);
    await sleep(DELAY_AFTER_ITEM);
  }

  /** Digita somente a quantidade. O cursor começa na coluna Quantidade. */
  private async typeQuantity(quantity: number) {
    const kb = this.kb!;

    await this.waitResponsive();
    await kb.typeText(String(quantity).replace('.', ','));
    await sleep(DELAY_AFTER_TYPING);
    await this.waitResponsive();
    await kb.snap();

    // Desce para a quantidade do próximo produto.
    await this.move('DOWN', 1, 'descendo após digitar a quantidade', true);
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
      if (!this.kb || this.kb.dead) this.kb = new PowerShellKeyboard();
      const kb = this.kb;
      await kb.ready();
      const status = await kb.status();
      if (status !== 'OK') {
        throw new Error(`Falha ao preparar o teclado: ${status || kb.lastError() || 'sem detalhes'}`);
      }
      await kb.numBase(); // guarda o estado do Num Lock para devolver igual no fim
      await this.focusNotWin();

      // ETAPA 1: digita todos os códigos, um por linha.
      let q = 0;
      while (q < queue.length) {
        if (!(await this.checkpoint())) break;

        const index = queue[q];
        const { code } = items[index];
        const emit = (status: ProgressEvent['status']) => this.send('automation:progress', { index, status, done, total });

        emit('typing');
        try {
          await this.typeCode(code);
        } catch (err) {
          if (err instanceof StuckError) {
            emit('waiting');
            this.isPaused = true;
            this.send(
              'automation:stuck',
              `Travou durante a etapa dos códigos (${err.where}). Pausado: confira o cursor na coluna Código da linha atual, corrija o conteúdo se necessário e aperte Play ou F1 para tentar novamente.`,
            );
            continue;
          }
          throw err;
        }

        q++;
      }

      // Se a automação foi interrompida, não inicia a etapa das quantidades.
      if (this.stopRequested) return;

      // ETAPA 2: volta para a primeira linha e alcança a coluna Quantidade.
      // Após a etapa anterior, o cursor está na coluna Código da linha seguinte
      // à última linha preenchida.
      if (queue.length > 0) {
        if (!(await this.checkpoint())) return;
        await this.move('UP', queue.length, 'voltando para a primeira linha');
        await this.move('RIGHT', RIGHTS_TO_QTY, 'indo para a coluna Quantidade');

        // ETAPA 3: digita todas as quantidades, uma por linha.
        q = 0;
        while (q < queue.length) {
          if (!(await this.checkpoint())) break;

          const index = queue[q];
          const { quantity } = items[index];
          const emit = (status: ProgressEvent['status']) => this.send('automation:progress', { index, status, done, total });

          emit('typing');
          try {
            await this.typeQuantity(quantity);
          } catch (err) {
            if (err instanceof StuckError) {
              emit('waiting');
              this.isPaused = true;
              this.send(
                'automation:stuck',
                `Travou durante a etapa das quantidades (${err.where}). Pausado: confira o cursor na coluna Quantidade da linha atual, corrija o conteúdo se necessário e aperte Play ou F1 para tentar novamente.`,
              );
              continue;
            }
            throw err;
          }

          done++;
          emit('done');
          q++;
        }
      }
    } catch (err) {
      this.send('automation:error', err instanceof Error ? err.message : String(err));
    } finally {
      globalShortcut.unregister('Escape');
      try {
        await this.kb?.numFix(); // garante o Num Lock como estava antes
      } catch {
        /* ignora */
      }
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
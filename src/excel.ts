import * as XLSX from 'xlsx';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { NfItem } from './types';

const START_ROW_INDEX = 3; // linha 4 (índice base 0)
const COL_CODE = 2; // C  → código a partir de C4
const COL_QTY_L = 11; // L → "HORT PEDIDO", "FRUT JASP"
const COL_QTY_K = 10; // K → demais abas

const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
/** Abas cujo nome contém FRUT ou HORT (ex.: "HORT PEDIDO", "FRUT JASP") leem a quantidade na coluna L. */
const usesColumnL = (sheetName: string) => /FRUT|HORT/.test(normalize(sheetName));

/** Lê o arquivo; se estiver bloqueado (ex.: aberto no Excel), lê uma cópia temporária. */
function readFileSafe(filePath: string): Buffer {
  try {
    return fs.readFileSync(filePath);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code ?? '';
    if (!['EBUSY', 'EPERM', 'EACCES'].includes(code)) throw err;
    const tmp = path.join(os.tmpdir(), `nf-${Date.now()}${path.extname(filePath)}`);
    fs.copyFileSync(filePath, tmp);
    try {
      return fs.readFileSync(tmp);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }
}

// Funciona com .xlsx e .xlsm (habilitada para macro). Macros (VBA) nunca são executadas.
function readWorkbook(filePath: string, opts: XLSX.ParsingOptions = {}) {
  return XLSX.read(readFileSafe(filePath), { type: 'buffer', cellDates: false, ...opts });
}

export function readSheetNames(filePath: string): string[] {
  return readWorkbook(filePath, { bookSheets: true }).SheetNames;
}

function toNumber(v: unknown): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return parseFloat(v.trim().replace(',', '.'));
  return NaN;
}

export function readItems(filePath: string, sheetName: string): NfItem[] {
  const wb = readWorkbook(filePath, { sheets: sheetName });
  const ws = wb.Sheets[sheetName];
  if (!ws || !ws['!ref']) return [];

  // Garante que os índices de coluna/linha comecem em A1
  const range = XLSX.utils.decode_range(ws['!ref']);
  range.s.r = 0;
  range.s.c = 0;
  ws['!ref'] = XLSX.utils.encode_range(range);

  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null, blankrows: true });
  const qtyCol = usesColumnL(sheetName) ? COL_QTY_L : COL_QTY_K;

  const items: NfItem[] = [];
  for (let i = START_ROW_INDEX; i < rows.length; i++) {
    const row = rows[i] ?? [];
    const rawCode = row[COL_CODE];
    const code = rawCode === null || rawCode === undefined ? '' : String(rawCode).trim();
    const quantity = toNumber(row[qtyCol]);
    if (!code || !Number.isFinite(quantity) || quantity <= 0) continue; // ignora vazias / qtd <= 0
    items.push({ code, quantity, status: 'waiting' });
  }
  return items;
}

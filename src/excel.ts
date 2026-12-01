import * as XLSX from 'xlsx';
import type { NfItem } from './types';

const START_ROW_INDEX = 3; // linha 4 (índice base 0)
const COL_CODE = 0; // A
const COL_QTY_L = 11; // L → "HORT PEDIDO", "FRUT JASP"
const COL_QTY_K = 10; // K → demais abas
const SHEETS_WITH_QTY_IN_L = ['HORT PEDIDO', 'FRUT JASP'];

export function readSheetNames(filePath: string): string[] {
  return XLSX.readFile(filePath, { bookSheets: true }).SheetNames;
}

function toNumber(v: unknown): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return parseFloat(v.trim().replace(',', '.'));
  return NaN;
}

export function readItems(filePath: string, sheetName: string): NfItem[] {
  const wb = XLSX.readFile(filePath, { sheets: sheetName, cellDates: false });
  const ws = wb.Sheets[sheetName];
  if (!ws || !ws['!ref']) return [];

  // Garante que os índices de coluna/linha comecem em A1
  const range = XLSX.utils.decode_range(ws['!ref']);
  range.s.r = 0;
  range.s.c = 0;
  ws['!ref'] = XLSX.utils.encode_range(range);

  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null, blankrows: true });
  const qtyCol = SHEETS_WITH_QTY_IN_L.includes(sheetName.trim().toUpperCase()) ? COL_QTY_L : COL_QTY_K;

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

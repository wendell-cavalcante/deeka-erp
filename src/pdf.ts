import { getDocumentProxy } from 'unpdf';
import { readFileSafe } from './files';
import type { NfItem } from './types';

interface Piece {
  str: string;
  x: number;
  y: number;
}

/** Lê o PDF e devolve as linhas de texto (agrupa os pedaços de texto pela posição vertical). */
async function readPdfLines(filePath: string): Promise<string[]> {
  const pdf = await getDocumentProxy(new Uint8Array(readFileSafe(filePath)));
  const lines: string[] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    const pieces: Piece[] = [];
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      pieces.push({ str: item.str.trim(), x: item.transform[4], y: item.transform[5] });
    }

    // de cima para baixo; dentro da linha, da esquerda para a direita
    pieces.sort((a, b) => b.y - a.y || a.x - b.x);

    let row: Piece[] = [];
    let rowY = 0;
    const flush = () => {
      if (row.length) lines.push(row.sort((a, b) => a.x - b.x).map((r) => r.str).join(' '));
      row = [];
    };
    for (const piece of pieces) {
      if (row.length === 0 || Math.abs(piece.y - rowY) > 3.5) {
        flush();
        rowY = piece.y;
      }
      row.push(piece);
    }
    flush();
  }
  return lines;
}

/**
 * Linha de item do PDF. O código digitado é o **Código Loja** (3º número da linha, igual à coluna C da planilha).
 * A quantidade é o **Pedido**. Como o layout muda de PDF para PDF, usamos a *Data Validade* como âncora:
 *
 *  - Venda:   "... 7800 04/05/2027 R$ 8,9820 960 R$ 8.622,7200"  → depois da data: R$ venda, **Pedido**, R$ NF venda
 *  - Retorno: "... 120 20/07/2028 120"                            → depois da data: **Pedido**
 *
 * Depois da data, remove-se os valores "R$ ..." e o último número que sobra é o Pedido.
 */
const ROW_WITH_DATE = /^(\d+)\s+(\d+)\s+(\d+)\s+.+?\s\d{2}\/\d{2}\/\d{4}(?:\s+(.*))?$/;
// Plano B (PDF sem Data Validade): termina com um valor "R$ ..." e o Pedido é o número logo antes dele
const ROW_ENDS_WITH_MONEY = /^(\d+)\s+(\d+)\s+(\d+)\s+.+\s(\d+(?:,\d+)?)\s+R\$\s*\d[\d.]*,\d+$/;

function parseLine(line: string): { code: string; quantity: number } | null {
  let m = ROW_WITH_DATE.exec(line);
  if (m) {
    const withoutMoney = (m[4] ?? '').replace(/R\$\s*[\d.]*\d(?:,\d+)?/g, ' ');
    const nums = withoutMoney.match(/\d+(?:,\d+)?/g);
    if (!nums) return null;
    return { code: m[3], quantity: parseFloat(nums[nums.length - 1].replace(',', '.')) };
  }
  m = ROW_ENDS_WITH_MONEY.exec(line);
  if (m) return { code: m[3], quantity: parseFloat(m[4].replace(',', '.')) };
  return null;
}

export function parsePdfLines(lines: string[]): NfItem[] {
  const items: NfItem[] = [];
  for (const raw of lines) {
    const row = parseLine(raw.replace(/\s+/g, ' ').trim());
    if (!row) continue; // cabeçalho, títulos, totais...
    if (!row.code || !Number.isFinite(row.quantity) || row.quantity <= 0) continue;
    items.push({ code: row.code, quantity: row.quantity, status: 'waiting' });
  }
  return items;
}

export async function readPdfItems(filePath: string): Promise<NfItem[]> {
  return parsePdfLines(await readPdfLines(filePath));
}

import { useEffect, useRef } from 'react';
import type { ItemStatus, NfItem } from '../types';

const STATUS: Record<ItemStatus, { label: string; dot: string }> = {
  waiting: { label: 'Aguardando', dot: 'bg-muted/60' },
  typing: { label: 'Digitando...', dot: 'bg-fg animate-pulse' },
  done: { label: 'Concluído', dot: 'bg-green-500' },
};

export function ItemsTable({ items }: { items: NfItem[] }) {
  const activeRef = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [items]);

  return (
    <section className="min-h-0 flex-1 overflow-auto rounded-xl border border-line bg-surface">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-surface text-left text-muted">
          <tr className="border-b border-line">
            <th className="px-4 py-2 font-semibold">Código</th>
            <th className="px-4 py-2 font-semibold">Quantidade</th>
            <th className="px-4 py-2 font-semibold">Status</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 && (
            <tr>
              <td colSpan={3} className="px-4 py-8 text-center text-muted">
                Escolha um arquivo Excel para carregar os itens.
              </td>
            </tr>
          )}
          {items.map((it, i) => (
            <tr
              key={`${it.code}-${i}`}
              ref={it.status === 'typing' ? activeRef : undefined}
              className="border-b border-line last:border-0"
            >
              <td className="px-4 py-2">{it.code}</td>
              <td className="px-4 py-2">{it.quantity}</td>
              <td className="px-4 py-2">
                <span className="inline-flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${STATUS[it.status].dot}`} />
                  {STATUS[it.status].label}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

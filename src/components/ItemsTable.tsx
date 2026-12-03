import { useEffect, useRef } from 'react';
import type { ItemStatus, NfItem } from '../types';

const STATUS: Record<ItemStatus, { label: string; dot: string }> = {
  waiting: { label: 'Aguardando', dot: 'bg-muted/70' },
  typing: { label: 'Digitando...', dot: 'bg-fg animate-pulse' },
  done: { label: 'Pronto', dot: 'bg-green-500 animate-pop' },
};

export function ItemsTable({ items, emptyMessage }: { items: NfItem[]; emptyMessage: string }) {
  const activeRef = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [items]);

  const th = 'border-r border-line px-4 py-2.5 font-semibold last:border-r-0';
  const td = 'border-r border-line px-4 py-2.5 last:border-r-0';

  return (
    <section className="min-h-0 flex-1 overflow-auto rounded-xl border border-line bg-canvas">
      <table className="w-full text-sm">
        <thead className="sticky top-0 z-10 bg-surface text-left">
          <tr>
            <th className={th}>Código</th>
            <th className={th}>Quantidade</th>
            <th className={th}>Status</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 && (
            <tr>
              <td colSpan={3} className="animate-fade-in px-4 py-10 text-center text-muted">
                {emptyMessage}
              </td>
            </tr>
          )}
          {items.map((it, i) => (
            <tr
              key={`${it.code}-${i}`}
              ref={it.status === 'typing' ? activeRef : undefined}
              style={{ animationDelay: `${Math.min(i, 12) * 25}ms` }}
              className={`animate-rise-in border-t border-line transition-colors duration-300 ${
                it.status === 'typing' ? 'bg-surface' : ''
              }`}
            >
              <td className={td}>{it.code}</td>
              <td className={td}>{it.quantity}</td>
              <td className={td}>
                <span className="inline-flex items-center gap-2.5">
                  <span key={it.status} className={`h-2.5 w-2.5 rounded-full ${STATUS[it.status].dot}`} />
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

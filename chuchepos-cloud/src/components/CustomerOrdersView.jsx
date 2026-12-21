import React from 'react';
import { ClipboardList, MessageCircle } from 'lucide-react';

const ORDER_STATUS = {
  received: { label: 'Pedido recibido', cls: 'bg-sky-100 text-sky-900 border-sky-200' },
  delivered: { label: 'Entregado / Por cobrar', cls: 'bg-amber-100 text-amber-900 border-amber-200' },
  payment_reported: { label: 'Pago reportado', cls: 'bg-indigo-100 text-indigo-900 border-indigo-200' },
  paid: { label: 'Pagado', cls: 'bg-emerald-100 text-emerald-900 border-emerald-200' }
};

const cleanPhone = (p) => String(p || '').replace(/[^0-9]/g, '');

export default function CustomerOrdersView({
  myOrders, debtUsd, activeOrdersCount, billingRate, storeSettings, profile,
  accent, cardCls, mutedCls, isDark, formatUsd, formatBs, formatDate, getDaysDiff, onGoCatalog
}) {
  const wa = cleanPhone(storeSettings.storePhone);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className={`p-5 rounded-2xl border ${cardCls}`}>
          <span className={`text-xs font-bold uppercase ${mutedCls}`}>Saldo pendiente</span>
          <p className="text-2xl font-black mt-1 text-rose-600">{formatUsd(debtUsd)}</p>
          <p className={`text-xs ${mutedCls}`}>{formatBs(debtUsd * billingRate)}</p>
        </div>
        <div className={`p-5 rounded-2xl border ${cardCls}`}>
          <span className={`text-xs font-bold uppercase ${mutedCls}`}>Pedidos</span>
          <p className="text-2xl font-black mt-1">{myOrders.length}</p>
          <p className={`text-xs ${mutedCls}`}>{activeOrdersCount} activo(s)</p>
        </div>
      </div>

      {myOrders.length === 0 ? (
        <div className={`p-12 rounded-2xl border text-center space-y-3 ${cardCls}`}>
          <ClipboardList className="w-10 h-10 text-slate-400 mx-auto" />
          <p className="text-sm font-bold">Aún no tienes pedidos registrados.</p>
          <button
            type="button"
            onClick={onGoCatalog}
            style={{ backgroundColor: accent }}
            className="px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer"
          >
            Ir al catálogo
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {myOrders.map((o) => {
            const meta = ORDER_STATUS[o.status] || ORDER_STATUS.received;
            const bal = Math.max(0, (Number(o.totalUsd) || 0) - (Number(o.paidUsd) || 0));
            const days = o.dueDate ? getDaysDiff(o.dueDate) : null;
            const msg = encodeURIComponent(
              `Hola, envío comprobante de ${o.orderNumber} (${profile?.cedula || ''}) por ${formatUsd(bal)} / ${formatBs(bal * billingRate)}.`
            );

            return (
              <div key={o.id} className={`p-5 rounded-2xl border space-y-3 ${cardCls}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className={`font-mono text-xs font-bold ${mutedCls}`}>{o.orderNumber}</span>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${meta.cls}`}>
                        {meta.label}
                      </span>
                      {o.status === 'delivered' && days !== null && (
                        <span className={`text-xs font-bold ${days < 0 ? 'text-rose-600' : mutedCls}`}>
                          {days < 0 ? `Vencido (${Math.abs(days)}d)` : `Vence ${formatDate(o.dueDate)}`}
                        </span>
                      )}
                    </div>
                    <p className={`text-xs mt-1 ${mutedCls}`}>{formatDate(o.createdAt)}</p>
                  </div>
                  <div className="text-right">
                    <span className="text-base font-black block">{formatUsd(o.totalUsd)}</span>
                    <span className={`text-xs font-semibold ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                      {formatBs(o.status === 'paid' && o.paidBs ? o.paidBs : o.totalUsd * billingRate)}
                    </span>
                  </div>
                </div>
                <div className={`p-3 rounded-xl space-y-1 text-xs ${isDark ? 'bg-slate-950' : 'bg-slate-50'}`}>
                  {(o.items || []).map((it, idx) => (
                    <div key={idx} className="flex justify-between gap-2">
                      <span>{it.qty}× {it.name}</span>
                      <span className="font-bold">{formatUsd(it.qty * it.priceUsd)}</span>
                    </div>
                  ))}
                </div>
                {o.status === 'delivered' && wa && (
                  <a
                    href={`https://wa.me/${wa}?text=${msg}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Enviar comprobante
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

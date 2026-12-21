import React from 'react';
import { Phone, MapPin, CreditCard, LogOut } from 'lucide-react';

export default function CustomerProfileView({
  profile, customerDoc, debtUsd, isCustomer, isStaffPreview,
  profileForm, setProfileForm, savingProfile, onSaveProfile, onSignOut,
  accent, cardCls, mutedCls, inputCls, isDark, formatUsd
}) {
  return (
    <div className="max-w-xl mx-auto">
      <div className={`p-6 rounded-3xl border space-y-5 ${cardCls}`}>
        <div className="flex items-center justify-between gap-2 border-b border-slate-200/40 pb-4">
          <div>
            <h2 className="text-base font-black">Mi perfil</h2>
            <p className={`text-xs ${mutedCls}`}>Esta información se usa automáticamente en cada pedido.</p>
          </div>
          {profile?.cedula && (
            <span className="px-3 py-1 rounded-xl bg-slate-900 text-white font-mono text-xs font-bold">
              {profile.cedula}
            </span>
          )}
        </div>

        {isCustomer && customerDoc && (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className={`p-3 rounded-2xl border ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
              <span className={mutedCls}>Límite de crédito</span>
              <p className="text-base font-black mt-0.5 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4" style={{ color: accent }} />
                {formatUsd(customerDoc.creditLimitUsd || 30)}
              </p>
            </div>
            <div className={`p-3 rounded-2xl border ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
              <span className={mutedCls}>Deuda actual</span>
              <p className="text-base font-black mt-0.5 text-rose-600">{formatUsd(debtUsd)}</p>
            </div>
          </div>
        )}

        {isStaffPreview ? (
          <p className={`text-sm ${mutedCls}`}>
            Cierra la sesión de personal para probar el perfil de un cliente.
          </p>
        ) : (
          <form onSubmit={onSaveProfile} className="space-y-4">
            <div>
              <label className="block text-xs font-bold mb-1">Nombre y Apellido</label>
              <input
                type="text"
                required
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" /> WhatsApp
              </label>
              <input
                type="tel"
                required
                placeholder="0412-1234567"
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" /> Ubicación / Piso
              </label>
              <input
                type="text"
                required
                placeholder="Ej. P3, P4, MZ, Oficina 2"
                value={profileForm.zone}
                onChange={(e) => setProfileForm({ ...profileForm, zone: e.target.value })}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${inputCls}`}
              />
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={onSignOut}
                className="px-4 py-2.5 rounded-xl border border-rose-300 text-rose-600 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> Cerrar sesión
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                style={{ backgroundColor: accent }}
                className="px-5 py-2.5 rounded-xl text-white text-sm font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {savingProfile ? 'Guardando...' : 'Guardar cambios'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

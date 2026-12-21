import React, { useState } from 'react';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut
} from 'firebase/auth';
import { Store, Eye, EyeOff, AlertTriangle } from 'lucide-react';
import {
  normalizeCedula,
  isValidCedula,
  cedulaToAuthEmail,
  mapCustomerAuthError
} from '../lib/customerAuth.js';

const cleanPhone = (p) => String(p || '').replace(/[^0-9]/g, '');

export default function CustomerAuthScreen({ auth, storeSettings, onRegistered }) {
  const [mode, setMode] = useState('login');
  const [cedula, setCedula] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [zone, setZone] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const accent = storeSettings.accentColor || '#4f46e5';
  const waPhone = cleanPhone(storeSettings.storePhone);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const cleanCedula = normalizeCedula(cedula);
    if (!isValidCedula(cleanCedula)) {
      setError('Ingresa una cédula válida (ej. V-24567890 o solo los números).');
      return;
    }
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    const email = cedulaToAuthEmail(cleanCedula);

    if (mode === 'register') {
      if (name.trim().length < 2) {
        setError('Ingresa tu nombre y apellido.');
        return;
      }
      if (cleanPhone(phone).length < 7) {
        setError('Ingresa un número de WhatsApp válido.');
        return;
      }
      if (!zone.trim()) {
        setError('Indica tu ubicación o piso.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        try {
          await onRegistered(cred.user, {
            cedula: cleanCedula,
            name,
            phone,
            zone
          });
        } catch (profileErr) {
          await signOut(auth).catch(() => {});
          throw profileErr;
        }
      }
    } catch (err) {
      if (err?.code === 'auth/email-already-in-use') {
        setMode('login');
      }
      setError(mapCustomerAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200">
        <div className="bg-slate-900 p-7 text-center text-white space-y-2">
          {storeSettings.brandLogo ? (
            <img
              src={storeSettings.brandLogo}
              alt={storeSettings.storeName}
              className="w-14 h-14 mx-auto rounded-2xl object-contain bg-white p-1.5"
            />
          ) : (
            <div
              style={{ backgroundColor: accent }}
              className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center"
            >
              <Store className="w-7 h-7 text-white" />
            </div>
          )}
          <h1 className="text-xl font-black">{storeSettings.storeName || 'ChuchePOS Tienda'}</h1>
          <p className="text-xs text-slate-300">
            Ingresa con tu cédula y haz tus pedidos en segundos.
          </p>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                mode === 'login' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                mode === 'register' ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              Crear cuenta
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Cédula</label>
              <input
                type="text"
                required
                autoComplete="username"
                placeholder="Ej. V-24567890"
                value={cedula}
                onChange={(e) => setCedula(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono font-bold text-slate-900"
              />
            </div>

            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nombre y Apellido</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. María Pérez"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">WhatsApp</label>
                    <input
                      type="tel"
                      required
                      placeholder="0412-1234567"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Ubicación / Piso</label>
                    <input
                      type="text"
                      required
                      placeholder="Ej. P3, P4, MZ"
                      value={zone}
                      onChange={(e) => setZone(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Contraseña</label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder="Mínimo 6 caracteres"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label="Mostrar u ocultar contraseña"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 p-1 cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Confirmar contraseña</label>
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="Repite tu contraseña"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{ backgroundColor: accent }}
              className="w-full py-3 rounded-xl text-white text-sm font-extrabold disabled:opacity-50 cursor-pointer"
            >
              {loading
                ? 'Procesando...'
                : mode === 'login'
                ? 'Entrar a la tienda'
                : 'Registrarme y entrar'}
            </button>
          </form>

          {mode === 'login' && (
            <p className="text-center text-xs text-slate-500">
              {waPhone ? (
                <a
                  href={`https://wa.me/${waPhone}?text=${encodeURIComponent('Hola, necesito ayuda para recuperar el acceso a mi cuenta en la tienda.')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold hover:underline"
                >
                  ¿Olvidaste tu contraseña? Escríbenos por WhatsApp
                </a>
              ) : (
                '¿Olvidaste tu contraseña? Contacta al administrador.'
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

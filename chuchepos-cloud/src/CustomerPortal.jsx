import React, { useState, useEffect, useMemo } from 'react';
import { signOut } from 'firebase/auth';
import {
  collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc,
  onSnapshot, query, where
} from 'firebase/firestore';
import {
  ShoppingBag, Search, Plus, Minus, Trash2, User, LogOut,
  CheckCircle2, AlertTriangle, ClipboardList, Store, ShieldCheck, Edit3
} from 'lucide-react';
import CustomerAuthScreen from './components/CustomerAuthScreen.jsx';
import CustomerOrdersView from './components/CustomerOrdersView.jsx';
import CustomerProfileView from './components/CustomerProfileView.jsx';
import {
  normalizeCedula, cedulaToKey, isCustomerEmail, mapCustomerAuthError
} from './lib/customerAuth.js';

export default function CustomerPortalApp({
  db, auth, appId, storeOwnerId, user,
  formatBs, formatUsd, formatDate, normalizeText, getDaysDiff, categories
}) {
  const [storeSettings, setStoreSettings] = useState({
    storeName: 'ChuchePOS Tienda', storePhone: '', brandLogo: '',
    accentColor: '#4f46e5', surfaceTheme: 'light',
    billingRate: 1, bcvEur: 1, defaultCreditDays: 15
  });
  const [products, setProducts] = useState([]);
  const [profile, setProfile] = useState(null);
  const [customerDoc, setCustomerDoc] = useState(null);
  const [myOrders, setMyOrders] = useState([]);
  const [profileLoading, setProfileLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('catalog');
  const [toast, setToast] = useState(null);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Todas');
  const [cart, setCart] = useState([]);
  const [paymentMode, setPaymentMode] = useState('credit');
  const [orderNote, setOrderNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastOrder, setLastOrder] = useState(null);
  const [profileForm, setProfileForm] = useState({ name: '', phone: '', zone: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const isCustomer = isCustomerEmail(user?.email);
  const isStaffPreview = Boolean(user) && !isCustomer;
  const accent = storeSettings.accentColor || '#4f46e5';
  const billingRate = Number(storeSettings.billingRate) || Number(storeSettings.bcvEur) || 1;
  const isDark = storeSettings.surfaceTheme === 'dark' || storeSettings.surfaceTheme === 'midnight';

  const showToast = (message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => setToast((prev) => (prev && Date.now() - prev.id >= 3600 ? null : prev)), 3700);
  };

  useEffect(() => {
    if (!storeOwnerId || !user) return;
    const base = ['artifacts', appId, 'users', storeOwnerId];
    const unsubS = onSnapshot(doc(db, ...base, 'settings', 'general'), (snap) => {
      if (snap.exists()) setStoreSettings((prev) => ({ ...prev, ...snap.data() }));
    }, () => {});
    const unsubP = onSnapshot(collection(db, ...base, 'products'), (snap) => {
      setProducts(
        snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id, sku: x.sku || '', name: x.name || '', category: x.category || 'Otros',
            stock: Number(x.stock) || 0, priceUsd: Number(x.priceUsd) || 0, image: x.image || ''
          };
        }).sort((a, b) => a.name.localeCompare(b.name))
      );
    }, () => {});
    return () => { unsubS(); unsubP(); };
  }, [db, appId, storeOwnerId, user]);

  useEffect(() => {
    if (!storeOwnerId || !user || !isCustomer) {
      setProfile(null); setCustomerDoc(null); setMyOrders([]); return;
    }
    const base = ['artifacts', appId, 'users', storeOwnerId];
    setProfileLoading(true);
    const unsubA = onSnapshot(doc(db, ...base, 'customer_accounts', user.uid), async (snap) => {
      if (snap.exists()) {
        const acc = { id: snap.id, ...snap.data() };
        setProfile(acc);
        setProfileForm({ name: acc.name || '', phone: acc.phone || '', zone: acc.zone || '' });
        if (acc.customerDocId) {
          try {
            const cSnap = await getDoc(doc(db, ...base, 'customers', acc.customerDocId));
            if (cSnap.exists()) setCustomerDoc({ id: cSnap.id, ...cSnap.data() });
          } catch (_) {}
        }
      } else {
        setProfile(null);
      }
      setProfileLoading(false);
    }, () => setProfileLoading(false));

    const q = query(collection(db, ...base, 'orders'), where('customerAuthUid', '==', user.uid));
    const unsubO = onSnapshot(q, (snap) => {
      setMyOrders(
        snap.docs.map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      );
    }, () => {});
    return () => { unsubA(); unsubO(); };
  }, [db, appId, storeOwnerId, user, isCustomer]);

  const availableProducts = useMemo(() => {
    const q = normalizeText(search);
    return products.filter((p) =>
      p.stock > 0 &&
      (!q || normalizeText(p.name).includes(q) || normalizeText(p.sku).includes(q)) &&
      (catFilter === 'Todas' || p.category === catFilter)
    );
  }, [products, search, catFilter, normalizeText]);

  const cartItems = useMemo(() => cart.map((item) => {
    const live = products.find((p) => p.id === item.id);
    return live ? { ...live, qty: Math.min(item.qty, live.stock) } : null;
  }).filter((i) => i && i.qty > 0), [cart, products]);

  const cartCount = cartItems.reduce((a, b) => a + b.qty, 0);
  const cartTotalUsd = cartItems.reduce((a, b) => a + b.priceUsd * b.qty, 0);
  const debtUsd = useMemo(() => myOrders.reduce((acc, o) => {
    if (o.status === 'received' || o.status === 'paid') return acc;
    return acc + Math.max(0, (Number(o.totalUsd) || 0) - (Number(o.paidUsd) || 0));
  }, 0), [myOrders]);
  const activeOrdersCount = useMemo(() => myOrders.filter((o) => o.status !== 'paid').length, [myOrders]);

  const changeQty = (prod, delta) => {
    setLastOrder(null);
    setCart((prev) => {
      const ex = prev.find((i) => i.id === prod.id);
      if (!ex) return delta > 0 && prod.stock > 0 ? [...prev, { id: prod.id, qty: 1 }] : prev;
      const next = ex.qty + delta;
      if (next <= 0) return prev.filter((i) => i.id !== prod.id);
      if (next > prod.stock) return prev;
      return prev.map((i) => (i.id === prod.id ? { ...i, qty: next } : i));
    });
  };
  const getQty = (id) => cartItems.find((i) => i.id === id)?.qty || 0;

  const linkOrCreateCustomer = async (authUser, data) => {
    const base = ['artifacts', appId, 'users', storeOwnerId];
    const cleanCedula = normalizeCedula(data.cedula);
    const key = cedulaToKey(cleanCedula);
    const cleanName = String(data.name || '').trim().toUpperCase();
    const cleanPhoneVal = String(data.phone || '').trim();
    const cleanZone = String(data.zone || '').trim().toUpperCase();
    const now = new Date().toISOString();
    let linkedDocId = null;

    const tryClaim = async (snap) => {
      const d = snap.data();
      if (d.authUid && d.authUid !== authUser.uid) {
        throw new Error('Esta cédula ya tiene una cuenta web vinculada.');
      }
      await updateDoc(doc(db, ...base, 'customers', snap.id), {
        authUid: authUser.uid,
        phone: cleanPhoneVal || d.phone || '',
        zone: cleanZone || d.zone || '',
        name: cleanName || d.name || '',
        creditLimitUsd: Number(d.creditLimitUsd) || 30,
        updatedAt: now
      });
      return snap.id;
    };

    try {
      const idxSnap = await getDoc(doc(db, ...base, 'customer_cedula_index', key));
      if (idxSnap.exists()) {
        const idx = idxSnap.data();
        if (idx.authUid && idx.authUid !== authUser.uid) throw new Error('Esta cédula ya tiene una cuenta web vinculada.');
        if (idx.customerDocId) {
          const cSnap = await getDoc(doc(db, ...base, 'customers', idx.customerDocId));
          if (cSnap.exists()) linkedDocId = await tryClaim(cSnap);
        }
      }
    } catch (err) {
      if (String(err?.message || '').includes('vinculada')) throw err;
    }

    if (!linkedDocId) {
      try {
        const qs = await getDocs(query(collection(db, ...base, 'customers'), where('cedula', '==', cleanCedula)));
        if (!qs.empty) linkedDocId = await tryClaim(qs.docs[0]);
      } catch (err) {
        if (String(err?.message || '').includes('vinculada')) throw err;
      }
    }

    if (!linkedDocId) {
      const ref = await addDoc(collection(db, ...base, 'customers'), {
        cedula: cleanCedula, name: cleanName, phone: cleanPhoneVal, zone: cleanZone,
        creditLimitUsd: 30, authUid: authUser.uid, source: 'storefront_register',
        createdAt: now, updatedAt: now
      });
      linkedDocId = ref.id;
    }

    try {
      await setDoc(doc(db, ...base, 'customer_cedula_index', key), {
        cedula: cleanCedula, customerDocId: linkedDocId, authUid: authUser.uid, updatedAt: now
      }, { merge: true });
    } catch (_) {}

    const acc = {
      uid: authUser.uid, cedula: cleanCedula, name: cleanName, phone: cleanPhoneVal,
      zone: cleanZone, customerDocId: linkedDocId, role: 'Cliente', createdAt: now, updatedAt: now
    };
    await setDoc(doc(db, ...base, 'customer_accounts', authUser.uid), acc, { merge: true });
    return acc;
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!user || !isCustomer || !storeOwnerId) return;
    if (!profileForm.name.trim() || !profileForm.phone.trim() || !profileForm.zone.trim()) {
      showToast('Completa nombre, WhatsApp y ubicación/piso.', 'error'); return;
    }
    setSavingProfile(true);
    try {
      const base = ['artifacts', appId, 'users', storeOwnerId];
      const now = new Date().toISOString();
      const name = profileForm.name.trim().toUpperCase();
      const phone = profileForm.phone.trim();
      const zone = profileForm.zone.trim().toUpperCase();
      if (!profile) {
        const prefix = (user.email || '').split('@')[0].toUpperCase();
        const cedula = prefix.length >= 6 ? `${prefix[0]}-${prefix.slice(1)}` : '';
        await linkOrCreateCustomer(user, { cedula, name, phone, zone });
      } else {
        await setDoc(doc(db, ...base, 'customer_accounts', user.uid), {
          uid: user.uid, cedula: profile.cedula, role: 'Cliente', name, phone, zone, updatedAt: now
        }, { merge: true });
        if (profile.customerDocId) {
          await updateDoc(doc(db, ...base, 'customers', profile.customerDocId), {
            name, phone, zone, authUid: user.uid,
            creditLimitUsd: Number(customerDoc?.creditLimitUsd) || 30, updatedAt: now
          });
        }
      }
      showToast('Datos actualizados y guardados');
    } catch (err) {
      showToast(mapCustomerAuthError(err), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSubmitOrder = async (e) => {
    e.preventDefault();
    if (!user || !isCustomer || !storeOwnerId || cartItems.length === 0) return;
    if (!profile?.cedula || !profile?.name) {
      showToast('Completa tus datos en Mi perfil antes de pedir.', 'error');
      setActiveTab('profile'); return;
    }
    setSubmitting(true);
    try {
      const base = ['artifacts', appId, 'users', storeOwnerId];
      const now = new Date();
      const creditDays = Number(storeSettings.defaultCreditDays) || 15;
      const due = new Date(now); due.setDate(due.getDate() + creditDays);
      const orderNumber = `WEB-${Math.floor(10000 + Math.random() * 90000)}`;
      const totalUsd = Number(cartTotalUsd.toFixed(2));
      await addDoc(collection(db, ...base, 'orders'), {
        orderNumber, source: 'storefront_auth',
        customerAuthUid: user.uid, customerId: profile.customerDocId || user.uid,
        customerCedula: profile.cedula, customerName: profile.name,
        customerPhone: profile.phone || '', customerZone: profile.zone || '',
        notes: orderNote.trim(), status: 'received', paymentType: paymentMode,
        creditDays: paymentMode === 'credit' ? creditDays : 0, dueDate: due.toISOString(),
        items: cartItems.map((i) => ({
          id: i.id, sku: i.sku, name: i.name, qty: i.qty, priceUsd: Number(i.priceUsd) || 0, costUsd: 0
        })),
        totalUsd, profitUsd: 0, paidUsd: 0, billingRateAtCreation: billingRate,
        historyLog: [{
          status: 'received', at: now.toISOString(),
          note: orderNote.trim() ? `Pedido web (${profile.zone}) • Nota: ${orderNote.trim()}` : `Pedido web enviado (${profile.cedula})`
        }],
        createdAt: now.toISOString()
      });
      setLastOrder({ orderNumber, totalUsd, totalBs: totalUsd * billingRate, paymentMode, itemsCount: cartCount });
      setCart([]); setOrderNote('');
      showToast(`Pedido ${orderNumber} enviado`);
    } catch (err) {
      showToast(mapCustomerAuthError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (!storeOwnerId) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-7 text-center space-y-3">
          <Store className="w-10 h-10 text-amber-400 mx-auto" />
          <h1 className="text-lg font-black">Tienda no configurada</h1>
          <p className="text-sm text-slate-300">
            Solicita el enlace oficial al administrador o configura <code className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 text-xs">VITE_STORE_OWNER_ID</code>.
          </p>
        </div>
      </div>
    );
  }

  if (!user) return <CustomerAuthScreen auth={auth} storeSettings={storeSettings} onRegistered={linkOrCreateCustomer} />;

  const firstName = (profile?.name || 'Cliente').split(' ')[0];
  const cardCls = isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-500';
  const inputCls = isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900';

  return (
    <div className={`min-h-screen flex flex-col ${isDark ? 'bg-slate-950 text-slate-100' : 'bg-[#F4F6F9] text-slate-900'}`}>
      {toast && (
        <div className={`fixed bottom-20 md:bottom-6 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-2xl shadow-2xl border text-sm font-semibold ${toast.type === 'error' ? 'bg-rose-950 text-rose-100 border-rose-800' : 'bg-slate-900 text-white border-slate-700'}`}>
          {toast.type === 'error' ? <AlertTriangle className="w-4 h-4 text-rose-400" /> : <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
          <span>{toast.message}</span>
        </div>
      )}
      {isStaffPreview && (
        <div className="bg-amber-400 text-slate-950 px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5"><ShieldCheck className="w-4 h-4" /> Vista previa de tienda (sesión de personal activa)</span>
          <button type="button" onClick={() => signOut(auth)} className="px-2.5 py-1 rounded-lg bg-slate-950 text-white text-xs font-bold cursor-pointer">Cerrar sesión para probar como cliente</button>
        </div>
      )}
      <header className={`sticky top-0 z-20 border-b backdrop-blur-md px-4 py-3 ${isDark ? 'bg-slate-900/95 border-slate-800' : 'bg-white/95 border-slate-200'}`}>
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {storeSettings.brandLogo ? (
              <img src={storeSettings.brandLogo} alt={storeSettings.storeName} className="w-10 h-10 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0" />
            ) : (
              <div style={{ backgroundColor: accent }} className="w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0"><Store className="w-5 h-5" /></div>
            )}
            <div className="min-w-0">
              <h1 className="text-base font-black truncate">{storeSettings.storeName}</h1>
              <p className={`text-xs truncate ${mutedCls}`}>{isCustomer ? <>Hola, <strong>{firstName}</strong> • {profile?.cedula || 'Completar perfil'}</> : 'Catálogo de pedidos'}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className={`hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-bold ${isDark ? 'bg-slate-950 border-slate-700 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>Tasa: {formatBs(billingRate)}/$</span>
            {isCustomer && (
              <button type="button" onClick={() => signOut(auth)} className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${isDark ? 'border-slate-700 text-slate-200' : 'border-slate-200 text-slate-700'}`}>
                <LogOut className="w-4 h-4" /><span className="hidden sm:inline">Salir</span>
              </button>
            )}
          </div>
        </div>
        <nav className="max-w-6xl mx-auto mt-3 flex flex-wrap gap-2">
          {[
            { id: 'catalog', label: 'Catálogo', icon: Store, badge: cartCount || null },
            { id: 'orders', label: 'Mis pedidos', icon: ClipboardList, badge: activeOrdersCount || null },
            { id: 'profile', label: 'Mi perfil', icon: User }
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button key={t.id} type="button" onClick={() => setActiveTab(t.id)} style={active ? { backgroundColor: accent } : undefined}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer ${active ? 'text-white' : isDark ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-700'}`}>
                <Icon className="w-4 h-4" /><span>{t.label}</span>
                {t.badge ? <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${active ? 'bg-white text-slate-900' : 'bg-slate-900 text-white'}`}>{t.badge}</span> : null}
              </button>
            );
          })}
        </nav>
      </header>
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 pb-24">
        {isCustomer && !profileLoading && !profile && activeTab !== 'profile' && (
          <div className="mb-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm"><strong>Completa tu perfil una sola vez</strong><p className="text-xs">Guarda tu nombre, WhatsApp y piso para pedir más rápido.</p></div>
            <button type="button" onClick={() => setActiveTab('profile')} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer">Completar</button>
          </div>
        )}
        {activeTab === 'catalog' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-4">
              {lastOrder && (
                <div className="p-5 rounded-3xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-3">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                    <div>
                      <h2 className="text-base font-black">Pedido enviado: {lastOrder.orderNumber}</h2>
                      <p className="text-sm">{lastOrder.itemsCount} artículo(s) • <strong>{formatUsd(lastOrder.totalUsd)}</strong> ({formatBs(lastOrder.totalBs)})</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setActiveTab('orders')} className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold cursor-pointer">Ver mis pedidos</button>
                    <button type="button" onClick={() => setLastOrder(null)} className="px-4 py-2 rounded-xl bg-white border border-emerald-300 text-emerald-900 text-xs font-bold cursor-pointer">Seguir comprando</button>
                  </div>
                </div>
              )}
              <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row gap-2.5 ${cardCls}`}>
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input type="text" placeholder="Buscar producto..." value={search} onChange={(e) => setSearch(e.target.value)} className={`w-full pl-10 pr-4 py-2.5 rounded-xl border text-sm ${inputCls}`} />
                </div>
                <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className={`px-3 py-2.5 rounded-xl border text-xs font-bold ${inputCls}`}>
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                {availableProducts.map((p) => {
                  const qty = getQty(p.id);
                  return (
                    <div key={p.id} className={`rounded-2xl border p-3.5 flex flex-col justify-between ${cardCls}`}>
                      <div>
                        <div className={`h-28 rounded-xl flex items-center justify-center p-2 mb-2.5 ${isDark ? 'bg-slate-950' : 'bg-slate-50'}`}>
                          {p.image ? <img src={p.image} alt={p.name} className="max-h-24 object-contain" /> : <Store className="w-8 h-8 text-slate-400" />}
                        </div>
                        <span className={`text-[0.6875rem] font-bold uppercase ${isDark ? 'text-indigo-300' : 'text-indigo-700'}`}>{p.category}</span>
                        <h3 className="text-xs sm:text-sm font-extrabold line-clamp-2 mt-0.5">{p.name}</h3>
                        <span className={`text-xs block ${mutedCls}`}>{p.stock} disponibles</span>
                      </div>
                      <div className="pt-3 mt-3 border-t border-slate-200/40 flex items-end justify-between gap-2">
                        <div>
                          <span className="text-sm sm:text-base font-black block">{formatUsd(p.priceUsd)}</span>
                          <span className={`text-xs font-semibold ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>{formatBs(p.priceUsd * billingRate)}</span>
                        </div>
                        {qty === 0 ? (
                          <button type="button" onClick={() => changeQty(p, 1)} style={{ backgroundColor: accent }} className="p-2.5 rounded-xl text-white cursor-pointer"><Plus className="w-4 h-4" /></button>
                        ) : (
                          <div className="flex items-center gap-1 rounded-xl bg-slate-900 text-white p-1">
                            <button type="button" onClick={() => changeQty(p, -1)} className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"><Minus className="w-3.5 h-3.5" /></button>
                            <span className="text-xs font-black min-w-[1.25rem] text-center">{qty}</span>
                            <button type="button" onClick={() => changeQty(p, 1)} disabled={qty >= p.stock} className="p-1.5 rounded-lg hover:bg-slate-800 disabled:opacity-40 cursor-pointer"><Plus className="w-3.5 h-3.5" /></button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="lg:col-span-4">
              <form id="carrito-tienda" onSubmit={handleSubmitOrder} className={`rounded-3xl border p-5 shadow-sm lg:sticky lg:top-32 space-y-4 ${cardCls}`}>
                <div className="flex items-center justify-between border-b border-slate-200/40 pb-3">
                  <h2 className="text-sm font-black flex items-center gap-2"><ShoppingBag className="w-4 h-4" style={{ color: accent }} />Tu pedido ({cartCount})</h2>
                  {cartItems.length > 0 && <button type="button" onClick={() => setCart([])} className="text-xs font-bold text-rose-600 cursor-pointer">Vaciar</button>}
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {cartItems.length === 0 ? <p className={`text-xs text-center py-6 ${mutedCls}`}>Agrega productos con <strong>+</strong>.</p> : cartItems.map((it) => (
                    <div key={it.id} className={`p-2.5 rounded-xl flex items-center justify-between gap-2 text-xs ${isDark ? 'bg-slate-950' : 'bg-slate-50'}`}>
                      <div className="min-w-0"><p className="font-bold truncate">{it.name}</p><p className={mutedCls}>{it.qty} × {formatUsd(it.priceUsd)}</p></div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-black">{formatUsd(it.qty * it.priceUsd)}</span>
                        <button type="button" onClick={() => changeQty(it, -it.qty)} className="p-1 text-rose-500 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                  ))}
                </div>
                {isCustomer && profile && (
                  <div className={`p-3 rounded-2xl border text-xs space-y-0.5 ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold">Datos guardados</span>
                      <button type="button" onClick={() => setActiveTab('profile')} className="text-xs font-bold flex items-center gap-1 cursor-pointer" style={{ color: accent }}><Edit3 className="w-3 h-3" /> Editar</button>
                    </div>
                    <p className="font-bold">{profile.name}</p>
                    <p className={mutedCls}>{profile.cedula} • {profile.zone}</p>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setPaymentMode('credit')} className={`py-2.5 rounded-xl text-xs font-bold cursor-pointer ${paymentMode === 'credit' ? 'bg-amber-400 text-slate-950' : isDark ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-700'}`}>Crédito ({storeSettings.defaultCreditDays || 15}d)</button>
                  <button type="button" onClick={() => setPaymentMode('cash')} className={`py-2.5 rounded-xl text-xs font-bold cursor-pointer ${paymentMode === 'cash' ? 'bg-emerald-600 text-white' : isDark ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-700'}`}>Pago contado</button>
                </div>
                <input type="text" placeholder="Nota opcional (ej. entregar en recepción)" value={orderNote} onChange={(e) => setOrderNote(e.target.value)} className={`w-full px-3 py-2 rounded-xl border text-xs ${inputCls}`} />
                <div className="p-3.5 rounded-2xl bg-slate-900 text-white space-y-1">
                  <div className="flex justify-between text-xs"><span className="text-slate-300">Total USD:</span><span className="font-black text-base">{formatUsd(cartTotalUsd)}</span></div>
                  <div className="flex justify-between text-xs"><span className="text-slate-300">Ref. Bs:</span><span className="font-bold text-emerald-400">{formatBs(cartTotalUsd * billingRate)}</span></div>
                </div>
                <button type="submit" disabled={submitting || cartItems.length === 0 || isStaffPreview} style={{ backgroundColor: accent }} className="w-full py-3 rounded-xl text-white text-sm font-extrabold disabled:opacity-50 cursor-pointer">
                  {isStaffPreview ? 'Inicia sesión como cliente para pedir' : submitting ? 'Enviando...' : 'Confirmar pedido'}
                </button>
              </form>
            </div>
          </div>
        )}
        {activeTab === 'orders' && (
          <CustomerOrdersView myOrders={myOrders} debtUsd={debtUsd} activeOrdersCount={activeOrdersCount} billingRate={billingRate} storeSettings={storeSettings} profile={profile} accent={accent} cardCls={cardCls} mutedCls={mutedCls} isDark={isDark} formatUsd={formatUsd} formatBs={formatBs} formatDate={formatDate} getDaysDiff={getDaysDiff} onGoCatalog={() => setActiveTab('catalog')} />
        )}
        {activeTab === 'profile' && (
          <CustomerProfileView profile={profile} customerDoc={customerDoc} debtUsd={debtUsd} isCustomer={isCustomer} isStaffPreview={isStaffPreview} profileForm={profileForm} setProfileForm={setProfileForm} savingProfile={savingProfile} onSaveProfile={handleSaveProfile} onSignOut={() => signOut(auth)} accent={accent} cardCls={cardCls} mutedCls={mutedCls} inputCls={inputCls} isDark={isDark} formatUsd={formatUsd} />
        )}
      </main>
      {activeTab === 'catalog' && cartCount > 0 && (
        <div className="lg:hidden fixed bottom-4 inset-x-4 z-30">
          <a href="#carrito-tienda" style={{ backgroundColor: accent }} className="w-full px-4 py-3 rounded-2xl text-white shadow-2xl flex items-center justify-between text-sm font-extrabold">
            <span className="flex items-center gap-2"><ShoppingBag className="w-4 h-4" /> Ver pedido ({cartCount})</span>
            <span>{formatUsd(cartTotalUsd)}</span>
          </a>
        </div>
      )}
    </div>
  );
}

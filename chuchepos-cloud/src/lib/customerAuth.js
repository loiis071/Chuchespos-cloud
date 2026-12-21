export const CUSTOMER_EMAIL_DOMAIN = 'clientes.chuchepos.local';
const STORE_OWNER_STORAGE_KEY = 'chuchepos_store_owner_id';

export const normalizeCedula = (raw) => {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\./g, '')
    .replace(/\s+/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('TEMP-')) return cleaned;
  const matchWithPrefix = cleaned.match(/^([VEJGP])-?(\d{5,12})$/);
  if (matchWithPrefix) {
    return `${matchWithPrefix[1]}-${matchWithPrefix[2]}`;
  }
  const onlyDigits = cleaned.replace(/[^0-9]/g, '');
  if (onlyDigits.length >= 5 && onlyDigits.length <= 12 && /^[0-9-]+$/.test(cleaned)) {
    return `V-${onlyDigits}`;
  }
  return cleaned;
};

export const isValidCedula = (raw) => {
  const norm = normalizeCedula(raw);
  return /^[VEJGP]-\d{5,12}$/.test(norm);
};

export const cedulaToKey = (raw) => {
  return normalizeCedula(raw).replace(/[^A-Z0-9]/g, '');
};

export const cedulaToAuthEmail = (raw) => {
  const key = cedulaToKey(raw).toLowerCase();
  if (!key) return '';
  return `${key}@${CUSTOMER_EMAIL_DOMAIN}`;
};

export const isCustomerEmail = (email) => {
  return String(email || '').trim().toLowerCase().endsWith(`@${CUSTOMER_EMAIL_DOMAIN}`);
};

export const detectStorefrontRoute = () => {
  if (typeof window === 'undefined') return false;
  const pathname = (window.location.pathname || '').toLowerCase();
  const hash = (window.location.hash || '').toLowerCase();
  const params = new URLSearchParams(window.location.search || '');
  return (
    pathname === '/tienda' ||
    pathname.startsWith('/tienda/') ||
    pathname === '/catalogo' ||
    pathname.startsWith('/catalogo/') ||
    hash === '#tienda' ||
    hash.startsWith('#/tienda') ||
    hash === '#catalogo' ||
    hash.startsWith('#/catalogo') ||
    params.has('tienda') ||
    params.get('modo') === 'tienda'
  );
};

export const resolveStoreOwnerId = (configuredOwnerId = '') => {
  const envId = String(configuredOwnerId || '').trim();
  if (envId) return envId;
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search || '');
  const fromUrl = (params.get('store') || '').trim();
  if (fromUrl) {
    try {
      window.localStorage.setItem(STORE_OWNER_STORAGE_KEY, fromUrl);
    } catch (_) {}
    return fromUrl;
  }
  try {
    return (window.localStorage.getItem(STORE_OWNER_STORAGE_KEY) || '').trim();
  } catch (_) {
    return '';
  }
};

export const buildStorefrontUrl = (ownerId = '', configuredOwnerId = '') => {
  if (typeof window === 'undefined') return '/?tienda=1';
  const base = `${window.location.origin}/?tienda=1`;
  const envId = String(configuredOwnerId || '').trim();
  if (!envId && ownerId) {
    return `${base}&store=${encodeURIComponent(ownerId)}`;
  }
  return base;
};

export const mapCustomerAuthError = (err) => {
  const code = err?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'Esta cédula ya está registrada. Inicia sesión con tu contraseña.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Cédula o contraseña incorrecta.';
    case 'auth/weak-password':
      return 'La contraseña debe tener al menos 6 caracteres.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos. Espera unos minutos antes de volver a intentar.';
    case 'auth/operation-not-allowed':
      return 'El acceso por correo/contraseña no está habilitado en Firebase Authentication.';
    case 'permission-denied':
      return 'No hay permisos en Firestore para completar esta acción. Verifica las reglas publicadas.';
    default:
      return err?.message || 'Ocurrió un error al procesar tu solicitud.';
  }
};

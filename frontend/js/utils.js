function fmtINR(n) {
  return '₹' + Number(n || 0).toLocaleString('en-IN');
}
window.money = fmtINR;

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

function fmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  return Number.isNaN(dt.getTime())
    ? '—'
    : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtDateTime(d) {
  if (!d) return '—';
  const dt = new Date(d);
  return Number.isNaN(dt.getTime())
    ? '—'
    : dt.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function showToast(msg, typeOrErr) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  const isAdminToast = Boolean(document.querySelector('.sidebar'));
  if (isAdminToast) {
    const cls = typeof typeOrErr === 'string' ? typeOrErr : (typeOrErr ? 'error' : '');
    t.className = 'toast show' + (cls ? ' ' + cls : '');
  } else {
    t.className = 'toast show' + (typeOrErr ? ' err' : '');
  }
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.remove('show'), 2800);
}

function copyText(text) {
  const done = () => showToast('Copied: ' + text);
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(done).catch(() => showToast('Copy failed', true));
  } else {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      done();
    } catch {
      showToast('Copy failed', true);
    }
    ta.remove();
  }
}

function openModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.add('show');
  document.body.style.overflow = 'hidden';
  const first = m.querySelector('input, button, textarea');
  if (first) setTimeout(() => first.focus(), 80);
}

function closeModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.remove('show');
  if (!document.querySelector('.modal-overlay.show, .modal.show')) {
    document.body.style.overflow = '';
  }
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getShippingMode(lat, lng) {
  const loc = window.DHENORA_CONFIG.STORE_LOCATION;
  const rad = window.DHENORA_CONFIG.DELIVERY_RADIUS_KM;
  if (typeof lat !== 'number' || typeof lng !== 'number') {
    return { mode: 'SHADOWFAX', distanceKm: null };
  }
  const km = haversineKm(loc.lat, loc.lng, lat, lng);
  return { mode: km <= rad ? 'SELF_DELIVERY' : 'SHADOWFAX', distanceKm: km };
}

async function apiFetch(path, options = {}) {
  const base = (window.DHENORA_CONFIG && window.DHENORA_CONFIG.API_BASE) || '/api';
  const url = path.startsWith('http') ? path : `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  const isAdmin = path.startsWith('/admin');
  const token = isAdmin
    ? sessionStorage.getItem('dhenora_admin_token')
    : localStorage.getItem('dhenora_auth_token');

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }
  if (!res.ok) {
    const err = new Error((data && (data.error || data.message)) || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

function compressImage(file, maxW = 800, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();
    reader.onload = (e) => { img.src = e.target.result; };
    reader.onerror = reject;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ratio = Math.min(1, maxW / img.width);
      canvas.width = Math.round(img.width * ratio);
      canvas.height = Math.round(img.height * ratio);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = (e) => resolve(e.target.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}
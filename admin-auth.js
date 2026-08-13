// ===================================================
// ADMIN AUTH — نظام تسجيل دخول حقيقي (Hash + Session)
// ---------------------------------------------------
// لا يوجد سيرفر خلف هذا الموقع (Static Site)، لذلك هذا
// أقصى مستوى أمان ممكن على الـ Frontend وحده:
//   - كلمة المرور لا تُخزَّن كنص Plain Text أبدًا، فقط SHA-256 Hash.
//   - الجلسة (Session) تُخزَّن في sessionStorage بتوكن عشوائي + وقت انتهاء.
//   - أي صفحة Admin تتحقق من الجلسة فورًا وتحوّل لصفحة الدخول لو غير صالحة.
// عند رفع الموقع على استضافة تدعم Serverless Functions (Vercel / Netlify /
// Cloudflare Workers) يُنصح بنقل التحقق من كلمة المرور إلى API حقيقي بدل
// التحقق من الـ Hash داخل المتصفح، لأن أي Hash داخل الـ Frontend يمكن نظريًا
// استخراجه من الكود المصدري. هذا الملف مكتوب بحيث يسهل استبدال verifyPassword
// بطلب fetch إلى API لاحقًا دون تغيير باقي النظام.
// ===================================================

const ADMIN_AUTH_KEY = 'admin_auth';
const ADMIN_SESSION_KEY = 'admin_session';
const SESSION_DURATION_MS = 12 * 60 * 60 * 1000; // 12 ساعة

const DEFAULT_ADMIN = {
  name: 'Mohamed Yasser',
  photo: 'my-photo.png',
  // كلمة المرور الافتراضية: admin123 — غيّرها فورًا من الإعدادات بعد أول دخول
  passwordHash: null
};

async function sha256(text) {
  const enc = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
}

function readJSON(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null');
    return v == null ? fallback : v;
  } catch (e) { return fallback; }
}

function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch (e) { return false; }
}

async function ensureAdminAccount() {
  let acc = readJSON(ADMIN_AUTH_KEY, null);
  if (!acc || !acc.passwordHash) {
    const hash = await sha256('admin123');
    acc = Object.assign({}, DEFAULT_ADMIN, acc || {}, { passwordHash: hash });
    writeJSON(ADMIN_AUTH_KEY, acc);
  }
  return acc;
}

function getAdminAccount() {
  return readJSON(ADMIN_AUTH_KEY, null);
}

function saveAdminAccount(acc) {
  writeJSON(ADMIN_AUTH_KEY, acc);
  try { window.dispatchEvent(new CustomEvent('admin:profile-updated', { detail: acc })); } catch (e) {}
}

function randomToken() {
  const arr = new Uint8Array(24);
  crypto.getRandomValues(arr);
  return Array.from(arr).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
}

function startSession() {
  const session = { token: randomToken(), exp: Date.now() + SESSION_DURATION_MS };
  try { sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session)); } catch (e) {}
  return session;
}

function getSession() {
  try {
    const s = JSON.parse(sessionStorage.getItem(ADMIN_SESSION_KEY) || 'null');
    if (!s || !s.token || !s.exp) return null;
    if (Date.now() > s.exp) { sessionStorage.removeItem(ADMIN_SESSION_KEY); return null; }
    return s;
  } catch (e) { return null; }
}

function isAuthenticated() {
  return !!getSession();
}

function refreshSession() {
  const s = getSession();
  if (!s) return;
  s.exp = Date.now() + SESSION_DURATION_MS;
  try { sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(s)); } catch (e) {}
}

function endSession() {
  try { sessionStorage.removeItem(ADMIN_SESSION_KEY); } catch (e) {}
}

async function verifyPassword(password) {
  const acc = await ensureAdminAccount();
  const hash = await sha256(password || '');
  return hash === acc.passwordHash;
}

async function changePassword(currentPassword, newPassword) {
  const acc = await ensureAdminAccount();
  const okCurrent = await verifyPassword(currentPassword);
  if (!okCurrent) return { ok: false, error: 'current' };
  if (!newPassword || !newPassword.trim()) return { ok: false, error: 'empty' };
  acc.passwordHash = await sha256(newPassword);
  saveAdminAccount(acc);
  return { ok: true };
}

// يُستدعى في أعلى كل صفحة Admin محمية — تحويل فوري لو الجلسة غير صالحة
function guardAdminPage(loginPath) {
  if (!isAuthenticated()) {
    window.location.replace(loginPath || 'index-admin-login.html');
    return false;
  }
  document.documentElement.classList.add('auth-ok');
  return true;
}

function logActivity(type, text) {
  const list = readJSON('admin_activity', []);
  list.unshift({ id: 'a' + Date.now() + Math.random().toString(36).slice(2, 6), ts: Date.now(), type: type, text: text });
  writeJSON('admin_activity', list.slice(0, 100));
}

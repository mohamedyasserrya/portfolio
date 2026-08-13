// ===================================================
// ADMIN DASHBOARD — كل البيانات هنا حقيقية من localStorage
// المصدر المشترك بين اللوحة والموقع:
//   portfolio_projects   -> المشاريع (Single Source of Truth)
//   portofolio_messages  -> رسائل التواصل (نفس الاسم المستخدم في script.js)
//   portfolio_stats      -> زيارات حقيقية مسجلة من نفس المتصفح
//   site_settings        -> Formspree / Google Sheet / Tawk.to
//   admin_auth           -> بيانات الأدمن (name/photo/passwordHash)
//   admin_activity        -> سجل النشاطات
// ===================================================

if (!guardAdminPage('index-admin-login.html')) {
  // guardAdminPage يحوّل الصفحة فورًا — لا داعي لتنفيذ أي كود إضافي
  throw new Error('redirecting to login');
}

const CATEGORY_LABELS = {
  covers: 'كفرات', social: 'سوشيال ميديا', stories: 'استوري انستجرام',
  identity: 'هوية بصرية', print: 'طباعة'
};

function readJSON2(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? fallback : v; }
  catch (e) { return fallback; }
}
function writeJSON2(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
}
function uid(prefix) { return (prefix || 'id') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function escapeHTML(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function timeAgo(ts) {
  const diff = Math.max(0, Date.now() - ts);
  const m = Math.floor(diff / 60000), h = Math.floor(diff / 3600000), d = Math.floor(diff / 86400000);
  if (m < 1) return 'الآن';
  if (m < 60) return 'منذ ' + m + ' دقيقة';
  if (h < 24) return 'منذ ' + h + ' ساعة';
  if (d < 30) return 'منذ ' + d + ' يوم';
  return new Date(ts).toLocaleDateString('ar-EG');
}

// ===================================================
// TOASTS
// ===================================================
function showToast(message, type) {
  const wrap = document.getElementById('toastWrap');
  const el = document.createElement('div');
  el.className = 'toast ' + (type || 'success');
  el.textContent = message;
  wrap.appendChild(el);
  requestAnimationFrame(function () { el.classList.add('show'); });
  setTimeout(function () {
    el.classList.remove('show');
    setTimeout(function () { el.remove(); }, 300);
  }, 3200);
}

// ===================================================
// CONFIRM MODAL (generic)
// ===================================================
const confirmBackdrop = document.getElementById('confirmModalBackdrop');
let confirmResolver = null;
function askConfirm(title, desc, okLabel) {
  document.getElementById('confirmModalTitle').textContent = title;
  document.getElementById('confirmModalDesc').textContent = desc;
  document.getElementById('confirmOkBtn').textContent = okLabel || 'حذف';
  confirmBackdrop.classList.add('open');
  return new Promise(function (resolve) { confirmResolver = resolve; });
}
document.getElementById('confirmOkBtn').addEventListener('click', function () {
  confirmBackdrop.classList.remove('open');
  if (confirmResolver) confirmResolver(true);
});
document.getElementById('confirmCancelBtn').addEventListener('click', function () {
  confirmBackdrop.classList.remove('open');
  if (confirmResolver) confirmResolver(false);
});
confirmBackdrop.addEventListener('click', function (e) {
  if (e.target === confirmBackdrop) { confirmBackdrop.classList.remove('open'); if (confirmResolver) confirmResolver(false); }
});

// ===================================================
// PROFILE (avatar / name) — يظهر في 4 أماكن
// ===================================================
function applyProfile() {
  const acc = getAdminAccount() || { name: 'Admin', photo: 'my-photo.png' };
  document.getElementById('sbName').textContent = acc.name;
  document.getElementById('welcomeName').textContent = (acc.name || '').split(' ')[0] || acc.name;
  ['sbAvatar', 'topbarAvatar', 'settingsAvatarPreview'].forEach(function (id) {
    const el = document.getElementById(id);
    if (el && acc.photo) el.src = acc.photo;
  });
  const nameInput = document.getElementById('profileName');
  if (nameInput && document.activeElement !== nameInput) nameInput.value = acc.name || '';
}
window.addEventListener('admin:profile-updated', applyProfile);
applyProfile();

// ===================================================
// SIDEBAR / MOBILE DRAWER
// ===================================================
const sidebar = document.getElementById('sidebar');
const backdrop = document.getElementById('sidebarBackdrop');
function openSidebar() { sidebar.classList.add('open'); backdrop.classList.add('open'); }
function closeSidebar() { sidebar.classList.remove('open'); backdrop.classList.remove('open'); }
document.getElementById('menuToggle').addEventListener('click', openSidebar);
document.getElementById('sidebarClose').addEventListener('click', closeSidebar);
backdrop.addEventListener('click', closeSidebar);

// ===================================================
// LOGOUT
// ===================================================
document.getElementById('logoutBtn').addEventListener('click', async function () {
  const ok = await askConfirm('تسجيل الخروج', 'هل تريد بالتأكيد تسجيل الخروج من لوحة التحكم؟', 'تسجيل الخروج');
  if (!ok) return;
  logActivity('logout', 'تم تسجيل الخروج');
  endSession();
  window.location.replace('index-admin-login.html');
});

// ===================================================
// ROUTING (hash based)
// ===================================================
const PAGE_TITLES = { home: 'الرئيسية', analytics: 'التحليلات', messages: 'الرسائل', projects: 'المشاريع', settings: 'الإعدادات' };
function showPage(name) {
  if (!PAGE_TITLES[name]) name = 'home';
  document.querySelectorAll('.page').forEach(function (p) { p.classList.add('page-hidden'); });
  const el = document.getElementById('page-' + name);
  if (el) el.classList.remove('page-hidden');
  document.querySelectorAll('.nav-item').forEach(function (n) { n.classList.toggle('active', n.dataset.page === name); });
  document.getElementById('topbarTitle').textContent = PAGE_TITLES[name];
  closeSidebar();
  requestAnimationFrame(function () {
    document.querySelectorAll('.page:not(.page-hidden) .reveal-el').forEach(function (r, i) {
      setTimeout(function () { r.classList.add('in'); }, i * 60);
    });
  });
  if (name === 'analytics') renderAnalytics();
  if (name === 'messages') renderMessages();
  if (name === 'projects') renderProjects();
  if (name === 'home') renderHome();
  if (name === 'settings') renderSettings();
}
function routeFromHash() { showPage((location.hash || '#home').replace('#', '')); }
window.addEventListener('hashchange', routeFromHash);
routeFromHash();

// ===================================================
// DATA HELPERS
// ===================================================
function getProjects() { return readJSON2('portfolio_projects', []); }
function saveProjects(list) { writeJSON2('portfolio_projects', list); }
function getMessages() {
  const raw = readJSON2('portofolio_messages', []);
  let changed = false;
  const normalized = raw.map(function (m) {
    if (!m.id) { m.id = uid('m'); changed = true; }
    if (!m.status) { m.status = 'new'; changed = true; }
    return m;
  });
  if (changed) writeJSON2('portofolio_messages', normalized);
  return normalized;
}
function saveMessages(list) { writeJSON2('portofolio_messages', list); }
function getStats() { return readJSON2('portfolio_stats', { entries: [], baseViews: 0 }); }

// ===================================================
// HOME PAGE
// ===================================================
function renderHome() {
  const projects = getProjects();
  const messages = getMessages();
  const stats = getStats();
  const entries = stats.entries || [];

  document.getElementById('statViews').textContent = (stats.baseViews || entries.length || 0).toLocaleString('ar-EG');
  document.getElementById('statProjects').textContent = projects.length;
  document.getElementById('statMessages').textContent = messages.length;

  const cutoff30 = Date.now() - 30 * 86400000;
  const uniqueSessions = new Set(entries.filter(function (e) { return e.ts >= cutoff30; }).map(function (e) { return e.sess; }));
  document.getElementById('statVisitors').textContent = uniqueSessions.size;

  // أفضل المشاريع أداءً — لا توجد أنظمة تتبع لكل مشروع بعد، فلا نخترع أرقامًا.
  // الهيكل جاهز لاستقبال بيانات حقيقية فور ربط Analytics على مستوى المشروع.
  const wrap = document.getElementById('bestProjectsWrap');
  const top = projects.slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); }).slice(0, 5);
  if (!top.length) {
    wrap.innerHTML = '<div class="empty-state" style="padding:24px 0;"><p>لا توجد مشاريع بعد لعرض أدائها.</p></div>';
  } else {
    wrap.innerHTML = '<table class="perf-table"><thead><tr><th>المشروع</th><th>Views</th><th>Engagement</th></tr></thead><tbody>' +
      top.map(function (p) {
        const cover = (p.images && p.images[0]) || p.cover || '';
        return '<tr><td><div class="perf-name">' +
          (cover ? '<img class="perf-thumb" src="' + escapeHTML(cover) + '" onerror="this.style.display=\'none\'">' : '<div class="perf-thumb"></div>') +
          '<span>' + escapeHTML(p.name || 'مشروع') + '</span></div></td>' +
          '<td style="color:var(--text-faint)">—</td><td style="color:var(--text-faint)">—</td></tr>';
      }).join('') + '</tbody></table>' +
      '<p class="form-hint" style="margin-top:10px;">أعمدة Views/Engagement ستُعرض تلقائيًا فور ربط Analytics لكل مشروع على حدة.</p>';
  }

  const activity = readJSON2('admin_activity', []);
  const actEl = document.getElementById('activityList');
  if (!activity.length) {
    actEl.innerHTML = '<div class="empty-state" style="padding:24px 0;"><p>لا يوجد نشاط مسجل بعد.</p></div>';
  } else {
    actEl.innerHTML = activity.slice(0, 8).map(function (a) {
      return '<div class="activity-item"><span class="activity-dot"></span><div><div class="activity-text">' + escapeHTML(a.text) + '</div><div class="activity-time">' + timeAgo(a.ts) + '</div></div></div>';
    }).join('');
  }

  const unread = messages.filter(function (m) { return m.status === 'new'; }).length;
  const badge = document.getElementById('msgBadge');
  if (unread > 0) { badge.style.display = ''; badge.textContent = unread; } else { badge.style.display = 'none'; }
}

// ===================================================
// ANALYTICS PAGE
// ===================================================
let currentPeriod = 7;
document.getElementById('periodTabs').addEventListener('click', function (e) {
  const btn = e.target.closest('.period-tab');
  if (!btn) return;
  document.querySelectorAll('#periodTabs .period-tab').forEach(function (b) { b.classList.remove('active'); });
  btn.classList.add('active');
  currentPeriod = parseInt(btn.dataset.period, 10);
  renderAnalytics();
});

function categorizeRef(ref) {
  if (!ref) return 'Direct';
  const r = ref.toLowerCase();
  if (r.indexOf('google') !== -1) return 'Google';
  if (/facebook|instagram|twitter|x\.com|tiktok|linkedin|whatsapp/.test(r)) return 'Social Media';
  return 'Referral';
}

function renderAnalytics() {
  const stats = getStats();
  const entries = stats.entries || [];
  const cutoff = Date.now() - currentPeriod * 86400000;
  const inRange = entries.filter(function (e) { return e.ts >= cutoff; });

  // ---- Views chart (per day) ----
  const days = [];
  for (let i = currentPeriod - 1; i >= 0; i--) {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
    days.push({ key: d.toDateString(), label: d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }), count: 0 });
  }
  const dayMap = {}; days.forEach(function (d) { dayMap[d.key] = d; });
  inRange.forEach(function (e) {
    const key = new Date(e.ts).toDateString();
    if (dayMap[key]) dayMap[key].count++;
  });

  document.getElementById('viewsChart').innerHTML = buildLineChartSVG(days);

  // ---- Traffic sources ----
  const sourceCounts = { Direct: 0, Google: 0, 'Social Media': 0, Referral: 0, Other: 0 };
  inRange.forEach(function (e) { sourceCounts[categorizeRef(e.ref)]++; });
  renderTrafficList('trafficList', sourceCounts, inRange.length, {
    Direct: 'مباشر', Google: 'Google', 'Social Media': 'سوشيال ميديا', Referral: 'إحالة (Referral)', Other: 'أخرى'
  });

  // ---- Devices ----
  const deviceCounts = { desktop: 0, mobile: 0, tablet: 0 };
  inRange.forEach(function (e) { if (deviceCounts[e.device] !== undefined) deviceCounts[e.device]++; });
  renderTrafficList('deviceList', deviceCounts, inRange.length, { desktop: 'كمبيوتر', mobile: 'موبايل', tablet: 'تابلت' });
}

function renderTrafficList(elId, counts, total, labels) {
  const el = document.getElementById(elId);
  const keys = Object.keys(counts);
  if (!total) {
    el.innerHTML = '<div class="empty-state" style="padding:20px 0;"><p>لا توجد بيانات في هذه الفترة.</p></div>';
    return;
  }
  el.innerHTML = keys.map(function (k) {
    const pct = total ? Math.round((counts[k] / total) * 100) : 0;
    return '<div class="traffic-row"><span class="traffic-label">' + escapeHTML(labels[k] || k) + '</span>' +
      '<div class="traffic-bar-track"><div class="traffic-bar-fill" style="width:' + pct + '%"></div></div>' +
      '<span class="traffic-pct">' + pct + '%</span></div>';
  }).join('');
}

function buildLineChartSVG(days) {
  const w = 900, h = 220, pad = 30;
  const max = Math.max(1, Math.max.apply(null, days.map(function (d) { return d.count; })));
  const stepX = (w - pad * 2) / Math.max(1, days.length - 1);
  const pts = days.map(function (d, i) {
    const x = pad + i * stepX;
    const y = h - pad - (d.count / max) * (h - pad * 2);
    return { x: x, y: y, d: d };
  });
  const pathD = pts.map(function (p, i) { return (i === 0 ? 'M' : 'L') + p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ');
  const areaD = pathD + ' L' + pts[pts.length - 1].x.toFixed(1) + ',' + (h - pad) + ' L' + pts[0].x.toFixed(1) + ',' + (h - pad) + ' Z';
  const showEvery = days.length > 30 ? Math.ceil(days.length / 12) : (days.length > 10 ? 2 : 1);

  let svg = '<svg viewBox="0 0 ' + w + ' ' + h + '" xmlns="http://www.w3.org/2000/svg">';
  svg += '<defs><linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="#FF6B1A" stop-opacity="0.35"/><stop offset="100%" stop-color="#FF6B1A" stop-opacity="0"/></linearGradient></defs>';
  // grid lines
  for (let i = 0; i <= 3; i++) {
    const y = pad + (i * (h - pad * 2) / 3);
    svg += '<line x1="' + pad + '" y1="' + y.toFixed(1) + '" x2="' + (w - pad) + '" y2="' + y.toFixed(1) + '" stroke="#2b241c" stroke-width="1"/>';
  }
  svg += '<path d="' + areaD + '" fill="url(#areaGrad)"/>';
  svg += '<path d="' + pathD + '" fill="none" stroke="#FF6B1A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';
  pts.forEach(function (p, i) {
    svg += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3.5" fill="#FF6B1A"><title>' + p.d.label + ': ' + p.d.count + '</title></circle>';
    if (i % showEvery === 0) {
      svg += '<text x="' + p.x.toFixed(1) + '" y="' + (h - 6) + '" font-size="11" fill="#7d7367" text-anchor="middle" font-family="JetBrains Mono, monospace">' + p.d.label + '</text>';
    }
  });
  svg += '</svg>';
  return svg;
}

// ===================================================
// MESSAGES PAGE
// ===================================================
let msgFilter = 'all';
document.getElementById('msgFilterTabs').addEventListener('click', function (e) {
  const btn = e.target.closest('.period-tab');
  if (!btn) return;
  document.querySelectorAll('#msgFilterTabs .period-tab').forEach(function (b) { b.classList.remove('active'); });
  btn.classList.add('active');
  msgFilter = btn.dataset.filter;
  renderMessages();
});
document.getElementById('openTawkBtn').addEventListener('click', function () {
  window.open('https://tawk.to/chat/6a774f6824cb391d49ca36eb/1jvh0sci7', '_blank', 'noopener');
});

function renderMessages() {
  const list = getMessages().slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  const filtered = msgFilter === 'all' ? list : list.filter(function (m) { return m.status === msgFilter; });
  const wrap = document.getElementById('msgList');
  const empty = document.getElementById('msgEmpty');

  if (!filtered.length) {
    wrap.innerHTML = '';
    empty.style.display = '';
    return;
  }
  empty.style.display = 'none';

  wrap.innerHTML = filtered.map(function (m) {
    const statusLabel = { new: 'جديدة', read: 'مقروءة', replied: 'تم الرد' }[m.status] || 'جديدة';
    const dateStr = m.date ? new Date(m.date).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    return '<div class="msg-row ' + (m.status === 'new' ? 'unread' : '') + '" data-id="' + m.id + '">' +
      '<span class="msg-dot"></span>' +
      '<div class="msg-main">' +
        '<div class="msg-top"><span class="msg-name">' + escapeHTML(m.name || 'بدون اسم') + '</span><span class="msg-email">' + escapeHTML(m.email || '') + '</span></div>' +
        '<div class="msg-preview">' + escapeHTML(m.message || '') + '</div>' +
      '</div>' +
      '<div class="msg-meta">' +
        '<span class="badge badge-' + m.status + '">' + statusLabel + '</span>' +
        '<span class="msg-date">' + dateStr + '</span>' +
        '<div class="msg-actions">' +
          '<button class="msg-mark-read" title="تحديد كمقروءة"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></button>' +
          '<button class="msg-delete danger" title="حذف"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>' +
        '</div>' +
      '</div></div>';
  }).join('');

  wrap.querySelectorAll('.msg-row').forEach(function (row) {
    const id = row.dataset.id;
    row.addEventListener('click', function (e) {
      if (e.target.closest('.msg-actions')) return;
      openMessageDetail(id);
    });
    row.querySelector('.msg-mark-read').addEventListener('click', function (e) {
      e.stopPropagation();
      setMessageStatus(id, 'read');
    });
    row.querySelector('.msg-delete').addEventListener('click', async function (e) {
      e.stopPropagation();
      const ok = await askConfirm('حذف الرسالة', 'هل أنت متأكد أنك تريد حذف هذه الرسالة؟', 'حذف');
      if (!ok) return;
      const all = getMessages().filter(function (m) { return m.id !== id; });
      saveMessages(all);
      logActivity('message', 'تم حذف رسالة');
      showToast('تم حذف الرسالة', 'success');
      renderMessages(); renderHome();
    });
  });
}

function setMessageStatus(id, status) {
  const all = getMessages();
  const m = all.find(function (x) { return x.id === id; });
  if (!m) return;
  m.status = status;
  saveMessages(all);
  renderMessages(); renderHome();
}

const msgModalBackdrop = document.getElementById('msgModalBackdrop');
function openMessageDetail(id) {
  const all = getMessages();
  const m = all.find(function (x) { return x.id === id; });
  if (!m) return;
  if (m.status === 'new') setMessageStatus(id, 'read'); else renderMessages();

  document.getElementById('msgDetailMeta').innerHTML =
    '<div><span>الاسم</span>' + escapeHTML(m.name || '—') + '</div>' +
    '<div><span>البريد الإلكتروني</span>' + escapeHTML(m.email || '—') + '</div>' +
    '<div><span>الهاتف</span>' + escapeHTML(m.phone || '—') + '</div>' +
    '<div><span>التاريخ</span>' + (m.date ? new Date(m.date).toLocaleString('ar-EG') : '—') + '</div>';
  document.getElementById('msgDetailBody').textContent = m.message || '';
  document.getElementById('msgReplyBtn').href = m.email ? ('mailto:' + m.email + '?subject=' + encodeURIComponent('رد على رسالتك عبر البرتفوليو')) : '#';
  document.getElementById('msgMarkReplied').onclick = function () {
    setMessageStatus(id, 'replied');
    msgModalBackdrop.classList.remove('open');
    showToast('تم تحديد الرسالة كـ "تم الرد"', 'success');
  };
  msgModalBackdrop.classList.add('open');
}
document.getElementById('msgModalClose').addEventListener('click', function () { msgModalBackdrop.classList.remove('open'); });
msgModalBackdrop.addEventListener('click', function (e) { if (e.target === msgModalBackdrop) msgModalBackdrop.classList.remove('open'); });

// ===================================================
// PROJECTS PAGE
// ===================================================
let projectFilterCat = 'all';
let projectSearchQuery = '';

document.querySelectorAll('.filter-chip').forEach(function (chip) {
  chip.addEventListener('click', function () {
    document.querySelectorAll('.filter-chip').forEach(function (c) { c.classList.remove('active'); });
    chip.classList.add('active');
    projectFilterCat = chip.dataset.cat;
    renderProjects();
  });
});
document.getElementById('projectSearch').addEventListener('input', function (e) {
  projectSearchQuery = e.target.value.trim().toLowerCase();
  renderProjects();
});

function renderProjects() {
  const all = getProjects().slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  let list = all;
  if (projectFilterCat !== 'all') list = list.filter(function (p) { return p.category === projectFilterCat; });
  if (projectSearchQuery) list = list.filter(function (p) { return (p.name || '').toLowerCase().indexOf(projectSearchQuery) !== -1; });

  const grid = document.getElementById('projectGrid');
  const empty = document.getElementById('projectEmpty');
  if (!list.length) { grid.innerHTML = ''; empty.style.display = ''; return; }
  empty.style.display = 'none';

  const reorderable = projectFilterCat === 'all' && !projectSearchQuery;

  grid.innerHTML = list.map(function (p) {
    const cover = (p.images && p.images[0]) || p.cover || '';
    const statusBadge = p.status === 'hidden' ? '<span class="badge badge-hidden">مخفي</span>' : '<span class="badge badge-published">منشور</span>';
    return '<div class="project-card" data-id="' + p.id + '" draggable="' + (reorderable ? 'true' : 'false') + '">' +
      '<div class="project-thumb">' + (cover ? '<img src="' + escapeHTML(cover) + '" onerror="this.style.opacity=0.15">' : '') +
        statusBadge + '<span class="project-order">#' + (p.order || 0) + '</span></div>' +
      '<div class="project-body">' +
        '<div class="project-name">' + escapeHTML(p.name || 'بدون اسم') + '</div>' +
        '<div class="project-cat">' + (CATEGORY_LABELS[p.category] || p.category || '') + (p.client ? ' · ' + escapeHTML(p.client) : '') + '</div>' +
        (p.description ? '<div class="project-desc">' + escapeHTML(p.description) + '</div>' : '') +
      '</div>' +
      '<div class="project-actions">' +
        '<button class="proj-edit" title="تعديل"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4z"/></svg></button>' +
        '<button class="proj-toggle" title="' + (p.status === 'hidden' ? 'نشر' : 'إخفاء') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></button>' +
        '<button class="proj-dup" title="نسخ"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>' +
        '<button class="proj-delete danger" title="حذف"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>' +
      '</div></div>';
  }).join('');

  grid.querySelectorAll('.project-card').forEach(function (card) {
    const id = card.dataset.id;
    card.querySelector('.proj-edit').addEventListener('click', function () { openProjectModal(id); });
    card.querySelector('.proj-toggle').addEventListener('click', function () { toggleProjectStatus(id); });
    card.querySelector('.proj-dup').addEventListener('click', function () { duplicateProject(id); });
    card.querySelector('.proj-delete').addEventListener('click', async function () {
      const ok = await askConfirm('حذف المشروع', 'هل أنت متأكد أنك تريد حذف هذا المشروع؟', 'حذف');
      if (!ok) return;
      deleteProject(id);
    });

    if (reorderable) {
      card.addEventListener('dragstart', function () { card.classList.add('dragging'); });
      card.addEventListener('dragend', function () { card.classList.remove('dragging'); persistOrderFromDOM(); });
    }
  });

  if (reorderable) {
    grid.addEventListener('dragover', function (e) {
      e.preventDefault();
      const dragging = grid.querySelector('.dragging');
      if (!dragging) return;
      const after = getDragAfterElement(grid, e.clientX, e.clientY);
      if (after == null) grid.appendChild(dragging); else grid.insertBefore(dragging, after);
    });
  }
}

function getDragAfterElement(container, x, y) {
  const els = Array.prototype.slice.call(container.querySelectorAll('.project-card:not(.dragging)'));
  return els.reduce(function (closest, child) {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) return { offset: offset, element: child };
    return closest;
  }, { offset: -Infinity }).element;
}

function persistOrderFromDOM() {
  const ids = Array.prototype.map.call(document.querySelectorAll('#projectGrid .project-card'), function (c) { return c.dataset.id; });
  const all = getProjects();
  ids.forEach(function (id, i) {
    const p = all.find(function (x) { return x.id === id; });
    if (p) p.order = i + 1;
  });
  saveProjects(all);
  logActivity('project', 'تم تغيير ترتيب المشاريع');
  showToast('تم تحديث الترتيب', 'success');
  renderProjects();
}

function toggleProjectStatus(id) {
  const all = getProjects();
  const p = all.find(function (x) { return x.id === id; });
  if (!p) return;
  p.status = p.status === 'hidden' ? 'published' : 'hidden';
  saveProjects(all);
  logActivity('project', (p.status === 'hidden' ? 'تم إخفاء' : 'تم نشر') + ' مشروع "' + p.name + '"');
  showToast(p.status === 'hidden' ? 'تم إخفاء المشروع' : 'تم نشر المشروع', 'success');
  renderProjects(); renderHome();
}

function duplicateProject(id) {
  const all = getProjects();
  const p = all.find(function (x) { return x.id === id; });
  if (!p) return;
  const clone = Object.assign({}, p, { id: uid('p'), name: (p.name || 'مشروع') + ' (نسخة)', order: (all.length ? Math.max.apply(null, all.map(function (x) { return x.order || 0; })) : 0) + 1 });
  all.push(clone);
  saveProjects(all);
  logActivity('project', 'تم نسخ مشروع "' + p.name + '"');
  showToast('تم نسخ المشروع', 'success');
  renderProjects(); renderHome();
}

function deleteProject(id) {
  const all = getProjects();
  const p = all.find(function (x) { return x.id === id; });
  saveProjects(all.filter(function (x) { return x.id !== id; }));
  logActivity('project', 'تم حذف مشروع "' + (p ? p.name : '') + '"');
  showToast('تم حذف المشروع', 'success');
  renderProjects(); renderHome();
}

// ---- Project Modal (Add/Edit) ----
const projectModalBackdrop = document.getElementById('projectModalBackdrop');
function openProjectModal(id) {
  const form = document.getElementById('projectForm');
  form.reset();
  if (id) {
    const p = getProjects().find(function (x) { return x.id === id; });
    if (!p) return;
    document.getElementById('projectModalTitle').textContent = 'تعديل المشروع';
    document.getElementById('projectId').value = p.id;
    document.getElementById('projName').value = p.name || '';
    document.getElementById('projCategory').value = p.category || 'covers';
    document.getElementById('projStatus').value = p.status || 'published';
    document.getElementById('projClient').value = p.client || '';
    document.getElementById('projOrder').value = p.order || 0;
    document.getElementById('projLink').value = p.link || '';
    document.getElementById('projDesc').value = p.description || '';
    document.getElementById('projImages').value = (p.images || []).join('\n');
  } else {
    document.getElementById('projectModalTitle').textContent = 'إضافة مشروع';
    document.getElementById('projectId').value = '';
    const all = getProjects();
    document.getElementById('projOrder').value = (all.length ? Math.max.apply(null, all.map(function (x) { return x.order || 0; })) : 0) + 1;
  }
  projectModalBackdrop.classList.add('open');
}
document.getElementById('addProjectBtn').addEventListener('click', function () { openProjectModal(null); });
document.getElementById('projectModalClose').addEventListener('click', function () { projectModalBackdrop.classList.remove('open'); });
document.getElementById('projectCancelBtn').addEventListener('click', function () { projectModalBackdrop.classList.remove('open'); });
projectModalBackdrop.addEventListener('click', function (e) { if (e.target === projectModalBackdrop) projectModalBackdrop.classList.remove('open'); });

document.getElementById('uploadImageBtn').addEventListener('click', function () { document.getElementById('projImageFile').click(); });
document.getElementById('projImageFile').addEventListener('change', function (e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function () {
    const ta = document.getElementById('projImages');
    ta.value = (ta.value ? ta.value.trim() + '\n' : '') + reader.result;
    showToast('تمت إضافة الصورة للقائمة', 'success');
  };
  reader.readAsDataURL(file);
  e.target.value = '';
});

document.getElementById('projectForm').addEventListener('submit', function (e) {
  e.preventDefault();
  const id = document.getElementById('projectId').value;
  const images = document.getElementById('projImages').value.split(/[\n,]/).map(function (s) { return s.trim(); }).filter(Boolean);
  const data = {
    name: document.getElementById('projName').value.trim(),
    category: document.getElementById('projCategory').value,
    status: document.getElementById('projStatus').value,
    client: document.getElementById('projClient').value.trim(),
    order: parseInt(document.getElementById('projOrder').value, 10) || 0,
    link: document.getElementById('projLink').value.trim(),
    description: document.getElementById('projDesc').value.trim(),
    images: images,
    cover: images[0] || ''
  };
  if (!data.name) { showToast('اسم المشروع مطلوب', 'error'); return; }

  const all = getProjects();
  if (id) {
    const idx = all.findIndex(function (x) { return x.id === id; });
    if (idx !== -1) all[idx] = Object.assign({}, all[idx], data);
    logActivity('project', 'تم تعديل مشروع "' + data.name + '"');
    showToast('تم حفظ التعديلات', 'success');
  } else {
    all.push(Object.assign({ id: uid('p') }, data));
    logActivity('project', 'تم إضافة مشروع جديد "' + data.name + '"');
    showToast('تمت إضافة المشروع', 'success');
  }
  saveProjects(all);
  projectModalBackdrop.classList.remove('open');
  renderProjects(); renderHome();
});

// ===================================================
// SETTINGS PAGE
// ===================================================
function renderSettings() {
  applyProfile();
  const settings = readJSON2('site_settings', {});
  const base = (typeof SITE_SETTINGS !== 'undefined') ? SITE_SETTINGS : {};
  document.getElementById('formspreeInput').value = settings.formspreeUrl || base.formspreeUrl || '';
  document.getElementById('sheetInput').value = settings.sheetCsvUrl || base.sheetCsvUrl || '';
  document.getElementById('tawkInput').value = settings.tawkId || base.tawkId || '';
}

document.getElementById('changePhotoBtn').addEventListener('click', function () { document.getElementById('photoInput').click(); });
document.getElementById('photoInput').addEventListener('change', function (e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function () {
    const acc = getAdminAccount();
    acc.photo = reader.result;
    saveAdminAccount(acc);
    logActivity('settings', 'تم تحديث الصورة الشخصية');
    showToast('تم تحديث الصورة', 'success');
  };
  reader.readAsDataURL(file);
  e.target.value = '';
});

document.getElementById('profileForm').addEventListener('submit', function (e) {
  e.preventDefault();
  const acc = getAdminAccount();
  acc.name = document.getElementById('profileName').value.trim() || acc.name;
  saveAdminAccount(acc);
  logActivity('settings', 'تم تحديث اسم الأدمن');
  const el = document.getElementById('profileSuccess');
  el.style.display = ''; setTimeout(function () { el.style.display = 'none'; }, 2500);
});

document.querySelectorAll('#passwordForm .pw-field').forEach(function (field) {
  const input = field.querySelector('input');
  const eye = document.createElement('button');
  eye.type = 'button'; eye.className = 'pw-eye';
  eye.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  field.appendChild(eye);
  eye.addEventListener('click', function () { input.type = input.type === 'password' ? 'text' : 'password'; });
});

document.getElementById('passwordForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  const cur = document.getElementById('curPassword').value;
  const nw = document.getElementById('newPassword').value;
  const confirm = document.getElementById('confirmPassword').value;
  const errEl = document.getElementById('passwordError');
  const okEl = document.getElementById('passwordSuccess');
  errEl.style.display = 'none'; okEl.style.display = 'none';

  if (!nw.trim()) { errEl.textContent = 'كلمة المرور الجديدة لا يمكن أن تكون فارغة.'; errEl.style.display = ''; return; }
  if (nw !== confirm) { errEl.textContent = 'كلمة المرور الجديدة والتأكيد غير متطابقين.'; errEl.style.display = ''; return; }

  const result = await changePassword(cur, nw);
  if (!result.ok) {
    errEl.textContent = result.error === 'current' ? 'كلمة المرور الحالية غير صحيحة.' : 'حدث خطأ، حاول مرة أخرى.';
    errEl.style.display = '';
    return;
  }
  logActivity('settings', 'تم تغيير كلمة المرور');
  okEl.style.display = '';
  this.reset();
  setTimeout(function () { okEl.style.display = 'none'; }, 3000);
});

document.getElementById('integrationsForm').addEventListener('submit', function (e) {
  e.preventDefault();
  const settings = {
    formspreeUrl: document.getElementById('formspreeInput').value.trim(),
    sheetCsvUrl: document.getElementById('sheetInput').value.trim(),
    tawkId: document.getElementById('tawkInput').value.trim()
  };
  writeJSON2('site_settings', settings);
  logActivity('settings', 'تم تحديث إعدادات الربط (Formspree/Sheet/Tawk)');
  const el = document.getElementById('integrationsSuccess');
  el.style.display = ''; setTimeout(function () { el.style.display = 'none'; }, 3500);
});

// ===================================================
// INIT
// ===================================================
renderHome();

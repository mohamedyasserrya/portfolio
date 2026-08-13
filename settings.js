// ===================================================
// SITE SETTINGS — املأ القيم من admin.html (لوحة التحكم)
// أو عدّلها يدويًا هنا. تُحفظ أي تعديلات من البانل في متصفحك.
// ===================================================
const SITE_SETTINGS = {
  sheetCsvUrl: '',   // مثال: https://docs.google.com/spreadsheets/d/e/XXXXXXXX/pub?output=csv
  tawkId: '',        // مثال: 5f0a1b2c3d4e5f6a7b8c9d0e
  formspreeUrl: 'https://formspree.io/f/xnpajgzn'   // مثال: https://formspree.io/f/xxxxxxx
};

// تعديلات تم حفظها من لوحة التحكم (في المتصفح)
try {
  const saved = JSON.parse(localStorage.getItem('site_settings') || 'null');
  if (saved) Object.assign(SITE_SETTINGS, saved);
} catch (e) {}

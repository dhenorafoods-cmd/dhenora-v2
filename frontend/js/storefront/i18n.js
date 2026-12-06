const LANG_ORDER = ['en', 'kn', 'hi'];
const LANG_LABEL = { en: 'ಕನ್ನಡ', kn: 'हिन्दी', hi: 'English' };

function applyLanguage(lang) {
  if (!LANG_ORDER.includes(lang)) lang = 'en';
  if (typeof state !== 'undefined') {
    state.lang = lang;
    saveState();
  }
  document.body.classList.remove('lang-kn', 'lang-hi');
  if (lang === 'kn') document.body.classList.add('lang-kn');
  if (lang === 'hi') document.body.classList.add('lang-hi');
  document.documentElement.lang = lang;

  document.querySelectorAll('[data-en]').forEach((el) => {
    el.textContent = el.dataset[lang] || el.dataset.en;
  });
  document.querySelectorAll('[data-html-en]').forEach((el) => {
    const key = 'html' + lang.charAt(0).toUpperCase() + lang.slice(1);
    el.innerHTML = el.dataset[key] || el.dataset.htmlEn;
  });
  document.querySelectorAll('[data-placeholder-en]').forEach((el) => {
    const key = 'placeholder' + lang.charAt(0).toUpperCase() + lang.slice(1);
    el.placeholder = el.dataset[key] || el.dataset.placeholderEn;
  });
  const btn = document.getElementById('lang-btn');
  if (btn) btn.textContent = LANG_LABEL[lang];
}

function toggleLanguage() {
  const cur = (typeof state !== 'undefined' && state.lang) || 'en';
  const next = LANG_ORDER[(LANG_ORDER.indexOf(cur) + 1) % LANG_ORDER.length];
  applyLanguage(next);
}
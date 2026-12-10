/* Full-page EN / Kannada / Hindi — data attributes + runtime dictionary */
(function (global) {
  const DICT = {
    en: {
      added_cart: 'Added to cart',
      cart_empty: 'Your cart is empty.',
      shop_ghee: 'Shop ghee',
      sign_in_checkout: 'Sign in to checkout',
      product_missing: 'Product not found',
      no_products: 'No products yet. Add products in Admin → Products.',
      no_matches: 'No matches.',
      loading_orders: 'Loading orders…',
      no_orders: 'No orders yet.',
      sign_in_orders: 'Sign in to view orders.',
      sign_in: 'Sign in',
      create_account: 'Create Account',
      welcome_back: 'Welcome Back',
      auth_sub_login: 'Sign in with Google or your email / mobile number and password.',
      auth_sub_signup: 'Continue with Google or create an account with your email.',
      already_account: 'Already have an account?',
      new_here: 'New here?',
      invalid_email: 'Enter a valid email address',
      invalid_phone: 'Enter a valid Indian mobile number (10 digits, starts with 6–9)',
      full_name: 'Enter your full name',
      weak_password: 'Password is too weak',
      pw_mismatch: 'Passwords do not match',
      accept_terms: 'Please accept the Terms and Privacy Policy',
      enter_identifier: 'Enter your email or mobile number',
      enter_password: 'Enter your password',
      auth_failed: 'Authentication failed',
      signed_out: 'Signed out',
      copied: 'Copied',
      sign_in_referral: 'Sign in to get a referral code',
      save_address: 'Save a delivery address first',
      checkout_failed: 'Checkout failed',
      order_placed: 'Order placed',
      lang_btn_en: 'ಕನ್ನಡ',
      lang_btn_kn: 'हिंदी',
      lang_btn_hi: 'English',
      search_ph: 'Search pure ghee, honey, oils...',
      subtotal: 'Subtotal',
      proceed_checkout: 'Proceed to Checkout',
      remove: 'Remove',
      wishlist_disabled: 'Wishlist is disabled in this build. Use the cart instead.',
      add_to_cart: 'Add',
      pay_online: 'Pay securely',
      place_cod: 'Place COD Order'
    },
    kn: {
      added_cart: 'ಕಾರ್ಟ್‌ಗೆ ಸೇರಿಸಲಾಗಿದೆ',
      cart_empty: 'ನಿಮ್ಮ ಕಾರ್ಟ್ ಖಾಲಿಯಾಗಿದೆ.',
      shop_ghee: 'ತುಪ್ಪ ಖರೀದಿಸಿ',
      sign_in_checkout: 'ಚೆಕ್‌ಔಟ್‌ಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ',
      product_missing: 'ಉತ್ಪನ್ನ ಸಿಗಲಿಲ್ಲ',
      no_products: 'ಇನ್ನೂ ಉತ್ಪನ್ನಗಳಿಲ್ಲ. ಅಡ್ಮಿನ್‌ನಲ್ಲಿ ಸೇರಿಸಿ.',
      no_matches: 'ಹೊಂದಾಣಿಕೆ ಇಲ್ಲ.',
      loading_orders: 'ಆರ್ಡರ್‌ಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…',
      no_orders: 'ಇನ್ನೂ ಆರ್ಡರ್‌ಗಳಿಲ್ಲ.',
      sign_in_orders: 'ಆರ್ಡರ್‌ಗಳನ್ನು ನೋಡಲು ಸೈನ್ ಇನ್ ಮಾಡಿ.',
      sign_in: 'ಸೈನ್ ಇನ್',
      create_account: 'ಖಾತೆ ರಚಿಸಿ',
      welcome_back: 'ಮತ್ತೆ ಸ್ವಾಗತ',
      auth_sub_login: 'Google ಅಥವಾ ಇಮೇಲ್ / ಮೊಬೈಲ್ ಮತ್ತು ಪಾಸ್‌ವರ್ಡ್‌ನಿಂದ ಸೈನ್ ಇನ್ ಮಾಡಿ.',
      auth_sub_signup: 'Google ಮುಂದುವರಿಸಿ ಅಥವಾ ಇಮೇಲ್‌ನಿಂದ ಖಾತೆ ರಚಿಸಿ.',
      already_account: 'ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯೇ?',
      new_here: 'ಹೊಸಬರೇ?',
      invalid_email: 'ಸರಿಯಾದ ಇಮೇಲ್ ನಮೂದಿಸಿ',
      invalid_phone: 'ಸರಿಯಾದ ಭಾರತೀಯ ಮೊಬೈಲ್ ನಮೂದಿಸಿ (10 ಅಂಕಿ, 6–9 ರಿಂದ ಪ್ರಾರಂಭ)',
      full_name: 'ನಿಮ್ಮ ಪೂರ್ಣ ಹೆಸರು ನಮೂದಿಸಿ',
      weak_password: 'ಪಾಸ್‌ವರ್ಡ್ ದುರ್ಬಲವಾಗಿದೆ',
      pw_mismatch: 'ಪಾಸ್‌ವರ್ಡ್‌ಗಳು ಹೊಂದಿಕೆಯಾಗುತ್ತಿಲ್ಲ',
      accept_terms: 'ನಿಯಮಗಳು ಮತ್ತು ಗೌಪ್ಯತೆಯನ್ನು ಸ್ವೀಕರಿಸಿ',
      enter_identifier: 'ಇಮೇಲ್ ಅಥವಾ ಮೊಬೈಲ್ ನಮೂದಿಸಿ',
      enter_password: 'ಪಾಸ್‌ವರ್ಡ್ ನಮೂದಿಸಿ',
      auth_failed: 'ದೃಢೀಕರಣ ವಿಫಲವಾಗಿದೆ',
      signed_out: 'ಸೈನ್ ಔಟ್ ಆಗಿದೆ',
      copied: 'ನಕಲು ಮಾಡಲಾಗಿದೆ',
      sign_in_referral: 'ರೆಫರಲ್ ಕೋಡ್‌ಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ',
      save_address: 'ಮೊದಲು ವಿತರಣಾ ವಿಳಾಸ ಉಳಿಸಿ',
      checkout_failed: 'ಚೆಕ್‌ಔಟ್ ವಿಫಲವಾಗಿದೆ',
      order_placed: 'ಆರ್ಡರ್ ಇಡಲಾಗಿದೆ',
      lang_btn_en: 'ಕನ್ನಡ',
      lang_btn_kn: 'हिंदी',
      lang_btn_hi: 'English',
      search_ph: 'ಶುದ್ಧ ತುಪ್ಪ, ಜೇನು, ಎಣ್ಣೆ ಹುಡುಕಿ...',
      subtotal: 'ಉಪಮೊತ್ತ',
      proceed_checkout: 'ಚೆಕ್‌ಔಟ್‌ಗೆ ಮುಂದುವರಿಸಿ',
      remove: 'ತೆಗೆದುಹಾಕಿ',
      wishlist_disabled: 'ವಿಶ್‌ಲಿಸ್ಟ್ ನಿಷ್ಕ್ರಿಯ. ಕಾರ್ಟ್ ಬಳಸಿ.',
      add_to_cart: 'ಸೇರಿಸಿ',
      pay_online: 'ಸುರಕ್ಷಿತವಾಗಿ ಪಾವತಿಸಿ',
      place_cod: 'COD ಆರ್ಡರ್ ಇಡಿ'
    },
    hi: {
      added_cart: 'कार्ट में जोड़ा गया',
      cart_empty: 'आपकी कार्ट खाली है।',
      shop_ghee: 'घी खरीदें',
      sign_in_checkout: 'चेकआउट के लिए साइन इन करें',
      product_missing: 'उत्पाद नहीं मिला',
      no_products: 'अभी कोई उत्पाद नहीं। एडमिन में जोड़ें।',
      no_matches: 'कोई परिणाम नहीं।',
      loading_orders: 'ऑर्डर लोड हो रहे हैं…',
      no_orders: 'अभी कोई ऑर्डर नहीं।',
      sign_in_orders: 'ऑर्डर देखने के लिए साइन इन करें।',
      sign_in: 'साइन इन',
      create_account: 'खाता बनाएँ',
      welcome_back: 'वापसी पर स्वागत',
      auth_sub_login: 'Google या ईमेल / मोबाइल और पासवर्ड से साइन इन करें।',
      auth_sub_signup: 'Google से जारी रखें या ईमेल से खाता बनाएँ।',
      already_account: 'पहले से खाता है?',
      new_here: 'नए हैं?',
      invalid_email: 'सही ईमेल दर्ज करें',
      invalid_phone: 'सही भारतीय मोबाइल दर्ज करें (10 अंक, 6–9 से शुरू)',
      full_name: 'पूरा नाम दर्ज करें',
      weak_password: 'पासवर्ड कमज़ोर है',
      pw_mismatch: 'पासवर्ड मेल नहीं खाते',
      accept_terms: 'नियम और गोपनीयता स्वीकार करें',
      enter_identifier: 'ईमेल या मोबाइल दर्ज करें',
      enter_password: 'पासवर्ड दर्ज करें',
      auth_failed: 'प्रमाणीकरण विफल',
      signed_out: 'साइन आउट हो गया',
      copied: 'कॉपी हो गया',
      sign_in_referral: 'रेफरल कोड के लिए साइन इन करें',
      save_address: 'पहले डिलीवरी पता सहेजें',
      checkout_failed: 'चेकआउट विफल',
      order_placed: 'ऑर्डर हो गया',
      lang_btn_en: 'ಕನ್ನಡ',
      lang_btn_kn: 'हिंदी',
      lang_btn_hi: 'English',
      search_ph: 'शुद्ध घी, शहद, तेल खोजें...',
      subtotal: 'उप-योग',
      proceed_checkout: 'चेकआउट पर जाएँ',
      remove: 'हटाएँ',
      wishlist_disabled: 'विशलिस्ट बंद है। कार्ट उपयोग करें।',
      add_to_cart: 'जोड़ें',
      pay_online: 'सुरक्षित भुगतान',
      place_cod: 'COD ऑर्डर करें'
    }
  };

  function currentLang() {
    return (global.state && global.state.lang) || 'en';
  }

  function t(key) {
    const lang = currentLang();
    return (DICT[lang] && DICT[lang][key]) || (DICT.en && DICT.en[key]) || key;
  }

  function applyI18n(root) {
    const lang = currentLang();
    const scope = root || document;
    scope.querySelectorAll('[data-en]').forEach((el) => {
      const val = el.getAttribute('data-' + lang) || el.getAttribute('data-en');
      if (val == null) return;
      // Allow simple <em> in titles
      if (/<em>|<br\s*\/?>/i.test(val)) el.innerHTML = val;
      else el.textContent = val;
    });
    scope.querySelectorAll('[data-en-placeholder]').forEach((el) => {
      el.placeholder = el.getAttribute('data-' + lang + '-placeholder') || el.getAttribute('data-en-placeholder') || el.placeholder;
    });
    // search input special-case
    const search = document.getElementById('search-input');
    if (search && search.getAttribute('data-en')) {
      search.placeholder = search.getAttribute('data-' + lang) || search.getAttribute('data-en');
    }
    const btn = document.getElementById('lang-btn');
    if (btn) btn.textContent = t('lang_btn_' + (lang === 'en' ? 'en' : lang === 'kn' ? 'kn' : 'hi'));
    document.documentElement.lang = lang === 'kn' ? 'kn' : lang === 'hi' ? 'hi' : 'en';
  }

  // Override toggleLanguage from utils with full apply
  global.toggleLanguage = function toggleLanguage() {
    const order = ['en', 'kn', 'hi'];
    const i = order.indexOf(currentLang());
    global.state.lang = order[(i + 1) % order.length];
    if (typeof saveState === 'function') saveState();
    applyI18n(document);
  };

  global.t = t;
  global.applyI18n = applyI18n;
  global.I18N_DICT = DICT;

  // Apply on load after state exists
  function bootI18n() {
    if (!global.state) global.state = { lang: 'en' };
    if (!global.state.lang) global.state.lang = 'en';
    applyI18n(document);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootI18n);
  else bootI18n();
})(window);

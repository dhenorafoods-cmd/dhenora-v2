/* Scroll-reveal for product cards and sections. Safe: does nothing if IntersectionObserver is missing. */
(() => {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.documentElement.classList.add('js-reveal');
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  const watch = (root) => {
    root.querySelectorAll('.product-card, .refer-card, .refer-step, .section-title').forEach((el, i) => {
      if (el.dataset.rv) return;
      el.dataset.rv = '1';
      el.classList.add('reveal');
      el.style.setProperty('--d', Math.min(i % 6, 5) * 0.06 + 's');
      io.observe(el);
    });
  };
  const start = () => {
    watch(document);
    new MutationObserver(() => watch(document)).observe(document.body, { childList: true, subtree: true });
  };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
})();

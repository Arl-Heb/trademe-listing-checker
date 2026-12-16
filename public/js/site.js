// loaded in <head> (not deferred) so the `js` class is on the page before
// first paint, which is what lets the mobile menu start closed without a flash.
// everything else waits for the DOM.
document.documentElement.classList.add('js');

document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById('site-nav');
  if (!toggle || !nav) return;

  const label = toggle.querySelector('.nav-toggle__label');

  function setOpen(open) {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    label.textContent = open ? 'Close' : 'Menu';
  }

  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      toggle.focus();
    }
  });

  // close when a link inside is followed, including same-page anchors
  nav.addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });
});

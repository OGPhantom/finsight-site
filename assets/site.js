// FinSight site. Plain IIFE sections, no dependencies.

// The language switcher: remember the choice for the root page, and keep the section the
// reader is on (both languages use the same ids).
document.addEventListener('click', function (event) {
  var link = event.target.closest && event.target.closest('a[data-lang]');
  if (!link) return;
  try { localStorage.setItem('finsight-lang', link.dataset.lang); } catch (e) {}
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (location.hash && link.getAttribute('href').indexOf('#') < 0) {
    event.preventDefault();
    location.href = link.href + location.hash;
  }
});

var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// The home page's hero: three slides in a row that scrolls sideways and snaps, so a phone
// swipes it natively. This adds the dots and arrows under the button, keeps them in step with
// the slide in view, and hides the slides out of view from assistive tech. No autoplay.
(function () {
  var hero = document.querySelector('.hero');
  var track = hero && hero.querySelector('.slides');
  var controls = hero && hero.querySelector('.controls');
  if (!track || !controls) return;
  var slides = track.querySelectorAll('.slide');
  var dots = controls.querySelectorAll('.dots button');
  var copies = track.querySelectorAll('.copy');
  if (slides.length < 2) return;
  var current = 0;

  function mark(n) {
    current = n;
    // Focus inside a slide that goes out of view (the track also scrolls by arrow keys and
    // swipes) moves to the button of the slide coming in, instead of falling to the body.
    var active = document.activeElement;
    var lost = active !== track && track.contains(active) && !slides[n].contains(active);
    slides[n].removeAttribute('aria-hidden');
    slides[n].inert = false;
    if (lost) {
      var target = slides[n].querySelector('a, button');
      if (target) target.focus({ preventScroll: true });
    }
    for (var i = 0; i < slides.length; i++) {
      var on = i === n;
      if (!on) { slides[i].setAttribute('aria-hidden', 'true'); slides[i].inert = true; }
      if (dots[i]) dots[i].setAttribute('aria-current', on ? 'true' : 'false');
    }
  }

  function go(n) {
    n = (n + slides.length) % slides.length;
    track.scrollTo({ left: n * track.clientWidth, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    mark(n);
    return n;
  }

  // The slide that fills most of the track is the current one, however it got there.
  var seen = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.intersectionRatio >= 0.6) mark(Array.prototype.indexOf.call(slides, entry.target));
    });
  }, { root: track, threshold: 0.6 });
  slides.forEach(function (slide) { seen.observe(slide); });

  // The controls sit right under the lowest button of the three copies (they share a row).
  function place() {
    var bottom = 0;
    copies.forEach(function (copy) { bottom = Math.max(bottom, copy.offsetTop + copy.offsetHeight); });
    hero.style.setProperty('--controls-top', (bottom - (innerWidth >= 720 ? 92 : 76)) + 'px');
  }

  dots.forEach(function (dot, k) { dot.addEventListener('click', function () { go(k); }); });
  controls.querySelectorAll('[data-step]').forEach(function (button) {
    button.addEventListener('click', function () { go(current + Number(button.dataset.step)); });
  });

  // Arrow keys, Home and End while focus is on the dots or arrows; focus stays on the control
  // (on a dot it follows to the new current dot). Keys with a modifier are left to the browser.
  controls.addEventListener('keydown', function (event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    var to = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: slides.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    var n = go(to);
    if (event.target.parentNode && event.target.parentNode.classList.contains('dots')) dots[n].focus();
  });

  hero.classList.add('has-controls');
  controls.hidden = false;
  mark(0);
  place();
  if (window.ResizeObserver) new ResizeObserver(place).observe(hero);
  if (document.fonts) document.fonts.ready.then(place);
})();

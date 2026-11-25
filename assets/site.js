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

// Reduced motion is followed live: fn runs whenever the setting changes.
function onReduceMotion(fn) {
  if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', fn);
  else if (reduceMotion.addListener) reduceMotion.addListener(fn);
}

// The live phones of the home pages (assets/phone.js, loaded before this file). They never play by
// themselves: the hero plays the current slide's phone, the motion system below a card's phone.
// With reduced motion they keep their finished frame. Without IntersectionObserver nothing plays.
var phoneKit = window.FinSightPhone && window.FinSightPhone.version && window.IntersectionObserver ? window.FinSightPhone : null;

// A call into the kit (play, reset) that cannot stop this file: a phone that fails keeps its frame.
function phoneDo(action, el) {
  if (!phoneKit || !el) return false;
  try { phoneKit[action](el); return true; } catch (e) { if (window.console) console.error(e); return false; }
}

// Privacy and Support on wide screens: the section list marks the section being read, the last
// heading that has passed a line 120 px below the top of the window. The observer only says
// when a heading crosses that line (its root reaches far above the window); then the headings'
// positions decide.
(function () {
  var links = document.querySelectorAll('.toc a');
  if (!links.length || !window.IntersectionObserver) return;
  var line = 120;
  var heads = Array.prototype.map.call(links, function (a) { return document.getElementById(a.hash.slice(1)); });
  function update() {
    var n = -1;
    heads.forEach(function (h, i) { if (h && h.getBoundingClientRect().top <= line) n = i; });
    // At the bottom of the page the last headings never reach the line: then the section the
    // reader jumped to, if it is on screen, or else the last one on screen.
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) {
      var jumped = heads.indexOf(document.getElementById(location.hash.slice(1)));
      heads.forEach(function (h, i) { if (h && h.getBoundingClientRect().top < innerHeight && jumped < 0) n = i; });
      if (jumped >= 0 && heads[jumped].getBoundingClientRect().top < innerHeight) n = jumped;
    }
    links.forEach(function (a, i) { if (i === n) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  }
  // The line is measured from the bottom of the window, so the observer is rebuilt when the
  // window's height changes (debounced).
  var crossing = null;
  var height = 0;
  function watch() {
    if (crossing && innerHeight === height) return;
    height = innerHeight;
    if (crossing) crossing.disconnect();
    crossing = new IntersectionObserver(update, { rootMargin: '100000px 0px ' + (line - height) + 'px 0px' });
    heads.forEach(function (h) { if (h) crossing.observe(h); });
  }
  watch();
  var resizing = 0;
  addEventListener('resize', function () { clearTimeout(resizing); resizing = setTimeout(watch, 150); });
  var foot = document.querySelector('.foot');
  if (foot) new IntersectionObserver(update).observe(foot);
  addEventListener('hashchange', update);
})();

// The home page's hero: three slides in a row that scrolls sideways and snaps, so a phone
// swipes it natively. This adds the dots and arrows under the button, keeps them in step with
// the slide in view, and hides the slides out of view from assistive tech. No autoplay.
// A slide becomes the current one only where the track comes to rest (or at once, for a dot,
// an arrow or a key), never on the way: a jump from the first slide to the third passes the
// second without marking, announcing or playing it.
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

  // Each slide's phone plays its scene when the slide becomes the current one. Any other phone goes
  // back to its first frame, ready to play when its slide comes round again, but only once its
  // slide is wholly out of the track's view, and never with reduced motion (every phone then
  // keeps its finished frame; the kit finishes them all when the setting turns on).
  var phones = Array.prototype.map.call(slides, function (slide) { return slide.querySelector('[data-phone]'); });
  var playing = -1;
  var rewound = phones.map(function () { return false; });
  function phoneTo(n) {
    if (n === playing) return;
    playing = n;
    if (!reduceMotion.matches && phoneDo('play', phones[n])) rewound[n] = false;
  }
  function rewind() {
    if (!phoneKit || reduceMotion.matches) return;
    var box = track.getBoundingClientRect();
    phones.forEach(function (phone, i) {
      if (!phone || i === current || rewound[i]) return;
      var r = slides[i].getBoundingClientRect();
      if (r.right > box.left + 1 && r.left < box.right - 1) return; // still in sight
      if (phoneDo('reset', phone)) rewound[i] = true;
    });
  }
  onReduceMotion(function () {
    if (reduceMotion.matches) rewound = phones.map(function () { return false; });
    else rewind();
  });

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
    phoneTo(n);
  }

  function go(n) {
    n = (n + slides.length) % slides.length;
    if (n !== current) mark(n);
    track.scrollTo({ left: n * track.clientWidth, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    return n;
  }

  // Where the track comes to rest, the slide that fills most of it is the current one, however it
  // got there (a swipe, the trackpad, the keyboard inside the track, a resize). Rest is the
  // scrollend event where there is one, else 150 ms without a scroll event; a finger still on
  // the track is never rest.
  var held = false;
  var resting = 0;
  function settle() {
    clearTimeout(resting);
    if (held) return;
    var width = track.clientWidth;
    if (!width) return;
    var n = Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / width)));
    if (n !== current) mark(n);
    rewind();
  }
  track.addEventListener('scroll', function () { clearTimeout(resting); resting = setTimeout(settle, 150); }, { passive: true });
  if ('onscrollend' in window) track.addEventListener('scrollend', settle);
  track.addEventListener('touchstart', function () { held = true; }, { passive: true });
  ['touchend', 'touchcancel'].forEach(function (type) {
    track.addEventListener(type, function () { held = false; clearTimeout(resting); resting = setTimeout(settle, 150); }, { passive: true });
  });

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

  // The phones first (the kit may fail on an old browser), then the controls appear.
  if (!reduceMotion.matches) phones.forEach(function (phone, i) { if (phone && i && phoneDo('reset', phone)) rewound[i] = true; });
  mark(0);
  hero.classList.add('has-controls');
  controls.hidden = false;
  place();
  if (window.ResizeObserver) new ResizeObserver(place).observe(hero);
  if (document.fonts) document.fonts.ready.then(place);
})();

// Motion. The markup is the final state; this rewinds each [data-play] block (.is-armed) and
// plays it (.is-playing) once, when it enters the view. One IntersectionObserver for all of it.
// Blocks: "" reveal only, "pay" the Apple Pay moment with a ticking total, "fx" € → ≈ ₴ in the
// edit sheet, "ask" typed search, "fill" the privacy headline word by word, "phone" a live phone
// (its first frame while armed, its scene when played). With reduced motion the CSS fades
// instead, no figure counts, nothing types and the phones keep their finished frame; turned on
// midway, the counting and the typing stop on their final text. Without IntersectionObserver
// nothing is rewound: the page stays as the markup has it.
(function () {
  var blocks = document.querySelectorAll('[data-play]');
  if (!blocks.length || !window.IntersectionObserver) return;
  var still = reduceMotion.matches;
  var lang = document.documentElement.lang || 'en';

  // A figure in the text ("₴1,248.00", "1 248,00 ₴", "₴175") that counts up from data-tick's
  // values to its own, at data-at milliseconds. The page language's Intl format must give back
  // the exact text of the markup, or the figure is left alone. finish() stops it on that text.
  function ticker(el) {
    var text = el.textContent;
    var match = /\d(?:[\d\s,.]*\d)?/.exec(text);
    if (!match) return null;
    var digits = match[0];
    var decimals = /[.,]\d{2}$/.test(digits) ? 2 : 0;
    var value = Number(digits.replace(/\D/g, '')) / Math.pow(10, decimals);
    var format;
    try { format = new Intl.NumberFormat(lang, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }); } catch (e) { return null; }
    if (format.format(value) !== digits) return null;
    var head = text.slice(0, match.index);
    var tail = text.slice(match.index + digits.length);
    var steps = el.dataset.tick.split(' ').map(Number);
    var at = (el.dataset.at || '0').split(' ').map(Number);
    var timers = [];
    var done = false;
    function show(v) { el.textContent = head + format.format(v) + tail; }
    function run(from, to, ms) {
      var start = null;
      requestAnimationFrame(function frame(now) {
        if (done) return;
        if (start === null) start = now;
        var t = Math.min(1, (now - start) / ms);
        if (t < 1) { show(from + (to - from) * (1 - Math.pow(1 - t, 4))); requestAnimationFrame(frame); }
        else if (to === value) el.textContent = text; // the markup's own text, byte for byte
        else show(to);
      });
    }
    return {
      arm: function () { if (!done) show(steps[0]); },
      play: function () {
        if (done) return;
        steps.forEach(function (from, k) {
          var to = k + 1 < steps.length ? steps[k + 1] : value;
          timers.push(setTimeout(function () { run(from, to, 900); }, at[k] || 0));
        });
      },
      finish: function () {
        done = true;
        timers.forEach(clearTimeout);
        el.textContent = text;
      }
    };
  }

  function own(block, selector) {
    return Array.prototype.filter.call(block.querySelectorAll(selector), function (el) {
      return el.closest('[data-play]') === block;
    });
  }

  // The privacy headline, one span per word (an element inside counts as one word).
  function words(h) {
    var i = 0;
    Array.prototype.slice.call(h.childNodes).forEach(function (node) {
      if (node.nodeType !== 3) { node.classList.add('w'); node.style.setProperty('--i', i++); return; }
      var frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
        var w = document.createElement('span');
        w.className = 'w';
        w.style.setProperty('--i', i++);
        w.textContent = part;
        frag.appendChild(w);
      });
      h.replaceChild(frag, node);
    });
  }

  function start(block, ticks) {
    void block.offsetWidth; // let the rewound state render before the transition starts
    block.classList.remove('is-armed');
    block.classList.add('is-playing');
    ticks.forEach(function (t) { if (still) t.finish(); else t.play(); });
  }

  // The search question types itself, the beam runs under the field, then the answer rises.
  // item.asking stays true from the moment it is due until the answer starts.
  function ask(block, item) {
    var typed = block.querySelector('.typed');
    var text = typed.dataset.text;
    var n = 0;
    typed.classList.add('is-typing');
    (function next() {
      typed.textContent = text.slice(0, ++n);
      if (n < text.length) { item.timer = setTimeout(next, 35 + Math.random() * 30); return; }
      item.timer = setTimeout(function () {
        typed.classList.remove('is-typing');
        block.classList.add('is-beam');
        item.timer = setTimeout(function () { item.asking = false; start(block, item.ticks); }, 350);
      }, 250);
    })();
  }

  // The question's whole text, at once (reduced motion turned on while it was due or typing).
  function answer(block, item) {
    clearTimeout(item.timer);
    var typed = block.querySelector('.typed');
    if (typed.dataset.text != null) typed.textContent = typed.dataset.text;
    typed.classList.remove('is-typing');
    if (item.asking) { item.asking = false; start(block, item.ticks); }
  }

  var plays = [];
  function play(block) {
    var item = plays[block.dataset.playIndex];
    if (block.dataset.play === 'phone') {
      block.classList.remove('is-armed');
      if (!still) phoneDo('play', block);
      return;
    }
    if (block.dataset.play === 'ask' && !still && item.typing) {
      item.asking = true;
      item.timer = setTimeout(function () { ask(block, item); }, 300);
    } else {
      if (block.dataset.play === 'ask') answer(block, item);
      start(block, item.ticks);
    }
  }

  // Reduced motion turned on: every count and every question stops on its final text now
  // (the CSS fades what is left; the kit finishes the phones by itself).
  onReduceMotion(function () {
    still = reduceMotion.matches;
    if (!still) return;
    plays.forEach(function (item) {
      item.ticks.forEach(function (t) { t.finish(); });
      if (item.block.dataset.play === 'ask') answer(item.block, item);
    });
  });

  var seen = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      seen.unobserve(entry.target);
      play(entry.target);
    });
  // The root reaches far above the view, so a block the reader jumped past (an anchor, the
  // End key) counts as seen and plays out of sight instead of waiting there invisible.
  }, { rootMargin: '100000px 0px -12% 0px' });

  blocks.forEach(function (block) {
    if (block.getBoundingClientRect().bottom < 0) return; // already scrolled past: leave it as it is
    var ticks = still ? [] : own(block, '[data-tick]').map(ticker).filter(Boolean);
    ticks.forEach(function (t) { t.arm(); });
    if (block.dataset.play === 'fill' && !still) words(block.querySelector('h2'));
    if (block.dataset.play === 'phone' && !still) phoneDo('reset', block);
    if (block.dataset.play === 'ask' && !still) {
      var q = block.querySelector('.q');
      var typed = block.querySelector('.typed');
      q.style.minHeight = q.offsetHeight + 'px'; // the field keeps its height while it types
      typed.dataset.text = typed.textContent;
      typed.textContent = '';
    }
    block.dataset.playIndex = plays.push({ block: block, ticks: ticks, typing: block.dataset.play === 'ask' && !still, asking: false, timer: 0 }) - 1;
    block.classList.add('is-armed');
    seen.observe(block);
  });
})();

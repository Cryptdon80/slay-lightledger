/* LightLedger motion: 3D tilt, layered parallax, scroll reveal.
   Respects prefers-reduced-motion and touch pointers. No layout change. */
(function () {
  'use strict';
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Scroll reveal, also runs under reduced motion as instant show. */
  var reveals = document.querySelectorAll('.reveal');
  if (reduced || !('IntersectionObserver' in window)) {
    reveals.forEach(function (el) { el.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12 });
    reveals.forEach(function (el) { io.observe(el); });
  }
  if (reduced) return;

  var visual = document.getElementById('heroVisual');
  var stage = document.getElementById('tiltStage');
  if (!visual || !stage) return;
  var layers = visual.querySelectorAll('[data-depth]');
  var fine = window.matchMedia('(pointer: fine)').matches;

  var targetX = 0, targetY = 0, curX = 0, curY = 0, raf = null;

  function frame() {
    curX += (targetX - curX) * 0.075;
    curY += (targetY - curY) * 0.075;
    stage.style.transform =
      'rotateX(' + (-curY * 7).toFixed(2) + 'deg) rotateY(' + (curX * 9).toFixed(2) + 'deg)';
    layers.forEach(function (el) {
      var d = Number(el.getAttribute('data-depth')) || 0;
      el.style.setProperty('--px', (curX * d).toFixed(1) + 'px');
      el.style.setProperty('--py', (curY * d).toFixed(1) + 'px');
      if (el.classList.contains('icon-chip')) {
        el.style.transform = 'translate3d(' + (curX * d) + 'px,' + (curY * d) + 'px,40px)';
      }
    });
    if (Math.abs(targetX - curX) > 0.001 || Math.abs(targetY - curY) > 0.001) {
      raf = requestAnimationFrame(frame);
    } else { raf = null; }
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }

  if (fine) {
    visual.addEventListener('pointermove', function (e) {
      var r = visual.getBoundingClientRect();
      targetX = ((e.clientX - r.left) / r.width - 0.5) * 2;
      targetY = ((e.clientY - r.top) / r.height - 0.5) * 2;
      kick();
    });
    visual.addEventListener('pointerleave', function () {
      targetX = 0; targetY = 0; kick();
    });
  }

  /* Gentle scroll parallax on the whole hero visual, plus idle drift
     so the scene stays alive on touch devices too. */
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      var y = window.scrollY || 0;
      if (y < 900) visual.style.transform = 'translateY(' + (y * 0.06).toFixed(1) + 'px)';
      ticking = false;
    });
  }, { passive: true });

  if (!fine) {
    var t0 = performance.now();
    (function drift(now) {
      var t = (now - t0) / 1000;
      targetX = Math.sin(t * 0.55) * 0.35;
      targetY = Math.cos(t * 0.42) * 0.3;
      kick();
      requestAnimationFrame(drift);
    })(t0);
  }
})();

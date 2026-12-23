/* LightLedger motion: continuous 3D float scene.
   Phone, laptop and offline card tilt and parallax at different depths,
   driven by pointer on fine pointers and a gentle idle orbit everywhere,
   so the scene is always moving, mobile included.
   CSS handles float and shine. Reduced motion turns all of it off. */
(function () {
  'use strict';
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Scroll reveal, instant under reduced motion. */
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

  var pointerX = 0, pointerY = 0, curX = 0, curY = 0;
  var visible = true, raf = null, t0 = performance.now();

  function frame(now) {
    raf = null;
    if (!visible || document.hidden) return;
    var t = (now - t0) / 1000;
    /* Idle orbit keeps phone, laptop and card moving with no input.
       Pointer adds on top when present. */
    var idleX = Math.sin(t * 0.5) * 0.42;
    var idleY = Math.cos(t * 0.38) * 0.34;
    var targetX = idleX + pointerX;
    var targetY = idleY + pointerY;
    curX += (targetX - curX) * 0.06;
    curY += (targetY - curY) * 0.06;

    stage.style.transform =
      'perspective(1100px) rotateX(' + (3 - curY * 5).toFixed(2) +
      'deg) rotateY(' + (-4 + curX * 7).toFixed(2) + 'deg)';

    layers.forEach(function (el) {
      var d = Number(el.getAttribute('data-depth')) || 0;
      el.style.setProperty('--px', (curX * d).toFixed(1) + 'px');
      el.style.setProperty('--py', (curY * d * 0.7).toFixed(1) + 'px');
      /* Devices also tilt on their own axis, deeper layer tilts more. */
      el.style.setProperty('--rx', (-curY * d * 0.22).toFixed(2) + 'deg');
      el.style.setProperty('--ry', (curX * d * 0.3).toFixed(2) + 'deg');
      if (el.classList.contains('icon-chip')) {
        el.style.transform = 'translate3d(' + (curX * d).toFixed(1) + 'px,' +
          (curY * d * 0.7).toFixed(1) + 'px,70px)';
      }
    });
    raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }

  if (fine) {
    visual.addEventListener('pointermove', function (e) {
      var r = visual.getBoundingClientRect();
      pointerX = ((e.clientX - r.left) / r.width - 0.5) * 1.4;
      pointerY = ((e.clientY - r.top) / r.height - 0.5) * 1.4;
    });
    visual.addEventListener('pointerleave', function () {
      pointerX = 0; pointerY = 0;
    });
  }

  /* Pause the loop when the hero is offscreen or the tab is hidden. */
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) kick();
    }, { threshold: 0.02 }).observe(visual);
  }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) kick();
  });

  /* Gentle scroll parallax on the whole hero visual. */
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      var y = window.scrollY || 0;
      if (y < 900) visual.style.transform = 'translateY(' + (y * 0.05).toFixed(1) + 'px)';
      ticking = false;
    });
  }, { passive: true });

  kick();
})();

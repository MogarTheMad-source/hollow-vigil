/* Hollow Vigil: fit the 16:9 game frame inside the real visible screen.

   The frame used to be sized from 100vw/100dvh and centred in the full
   viewport. On Android 15+ with viewport-fit=cover (edge-to-edge) and in
   installed web apps, 100dvh includes the status bar and the navigation bar,
   so the top and bottom of the game sat under those system bars. Browser
   toolbars can also make the visible screen shorter than 100dvh.

   This measures the screen the player can really see (visualViewport, or
   innerWidth/innerHeight), subtracts the safe-area insets (env(...) read
   through the CSS variables --sat/--sar/--sab/--sal), fits a 16:9 rectangle
   inside that safe area without stretching, and writes the result to CSS
   variables. index.html uses them for the frame and for Player 2's pad.
   It runs once at load and on resize or rotation. It adds no render loop. */
(function () {
  'use strict';
  var root = (typeof document !== 'undefined') ? document.documentElement : null;
  if (!root || !root.style) return;
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  if (window.__viewfit) return;

  function px(v) {
    var n = parseFloat(v);
    return (n === n && isFinite(n)) ? n : 0;
  }

  function inset(name) {
    try {
      if (window.getComputedStyle) return Math.max(0, px(window.getComputedStyle(root).getPropertyValue(name)));
    } catch (e) { /* no styles */ }
    return 0;
  }

  function fit() {
    var vv = window.visualViewport;
    var iw = window.innerWidth || 1;
    var ih = window.innerHeight || 1;
    // Use the smaller of the two boxes: some browsers report a visual
    // viewport a fraction of a pixel wider than the laid-out screen, and a
    // zoomed or keyboard-shrunk viewport is smaller than innerWidth/Height.
    var vw = (vv && vv.width) ? Math.min(vv.width, iw) : iw;
    var vh = (vv && vv.height) ? Math.min(vv.height, ih) : ih;
    if (!(vw > 0) || !(vh > 0)) return;
    var t = inset('--sat');
    var r = inset('--sar');
    var b = inset('--sab');
    var l = inset('--sal');
    var aw = Math.max(1, vw - l - r);
    var ah = Math.max(1, vh - t - b);
    var fw = Math.min(aw, ah * 16 / 9);
    var fh = fw * 9 / 16;
    var fx = l + (aw - fw) / 2;
    var fy = t + (ah - fh) / 2;
    var s = root.style;
    s.setProperty('--vw', vw + 'px');
    s.setProperty('--vh', vh + 'px');
    s.setProperty('--fw', fw + 'px');
    s.setProperty('--fh', fh + 'px');
    s.setProperty('--fx', fx + 'px');
    s.setProperty('--fy', fy + 'px');
    s.setProperty('--inset-t', t + 'px');
    s.setProperty('--inset-r', r + 'px');
    s.setProperty('--inset-b', b + 'px');
    s.setProperty('--inset-l', l + 'px');
  }

  var queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
    raf(function () { queued = false; fit(); });
  }

  fit();
  window.addEventListener('resize', schedule);
  window.addEventListener('orientationchange', function () { fit(); schedule(); setTimeout(schedule, 300); });
  if (window.visualViewport && window.visualViewport.addEventListener) {
    window.visualViewport.addEventListener('resize', schedule);
    window.visualViewport.addEventListener('scroll', schedule);
  }
  if (window.screen && window.screen.orientation && window.screen.orientation.addEventListener) {
    window.screen.orientation.addEventListener('change', schedule);
  }
  if (document.addEventListener) document.addEventListener('DOMContentLoaded', fit);

  window.__viewfit = { fit: fit, schedule: schedule };
})();

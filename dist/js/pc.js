/* Hollow Vigil: computer extras.
   Fullscreen toggle, a controls button, auto pause when the window
   loses focus, and a normal mouse cursor over the game. */
(function () {
  if (TOUCH_UI) return;
  if (typeof document === 'undefined' || !document.getElementById) return;

  const frame = document.getElementById('frame');
  const body = document.body;
  if (!frame || !body) return;

  const style = document.createElement('style');
  style.textContent =
    '#game{cursor:default}' +
    '#fs-btn{position:absolute;z-index:20;top:13.5%;right:10.5%;height:26px;padding:0 10px;' +
    'font:bold 10px "Courier New",monospace;letter-spacing:1px;color:#ffe6b0;' +
    'background:rgba(60,44,20,0.75);border:1px solid rgba(232,189,99,0.55);border-radius:8px;' +
    'display:none;cursor:pointer;touch-action:manipulation}' +
    '#fs-btn:active{transform:scale(0.96)}' +
    'body[data-mode="paused"] #fs-btn{display:block}' +
    '#keys-btn{position:absolute;z-index:20;top:13.5%;left:10.5%;height:26px;padding:0 10px;' +
    'font:bold 10px "Courier New",monospace;letter-spacing:1px;color:#ffe6b0;' +
    'background:rgba(60,44,20,0.75);border:1px solid rgba(232,189,99,0.55);border-radius:8px;' +
    'display:none;cursor:pointer;touch-action:manipulation}' +
    '#keys-btn:active{transform:scale(0.96)}' +
    'body[data-mode="paused"] #keys-btn{display:block}' +
    'body[data-mode="keys"] #keys-btn,body[data-mode="keys"] #fs-btn{display:none}' +
    '#game:focus{outline:none}';
  document.head.appendChild(style);

  const btn = document.createElement('button');
  btn.id = 'fs-btn';
  btn.type = 'button';
  btn.textContent = 'FULLSCREEN';
  btn.setAttribute('aria-label', 'Toggle fullscreen');
  frame.appendChild(btn);

  function inFull() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function label() {
    btn.textContent = inFull() ? 'EXIT FULLSCREEN' : 'FULLSCREEN';
  }

  // go fullscreen on the page, not the frame: the game keeps its 16:9 shape
  btn.addEventListener('click', () => {
    if (inFull()) {
      const out = document.exitFullscreen || document.webkitExitFullscreen;
      if (out) out.call(document);
    } else {
      const el = document.documentElement;
      const go = el.requestFullscreen || el.webkitRequestFullscreen;
      if (go) {
        const p = go.call(el);
        if (p && p.catch) p.catch(() => {});
      }
    }
    btn.blur();
  });

  document.addEventListener('fullscreenchange', label);
  document.addEventListener('webkitfullscreenchange', label);
  label();

  // a clickable way into the controls menu, next to the fullscreen button
  const keysBtn = document.createElement('button');
  keysBtn.id = 'keys-btn';
  keysBtn.type = 'button';
  keysBtn.textContent = 'CONTROLS';
  keysBtn.setAttribute('aria-label', 'Change controls');
  frame.appendChild(keysBtn);
  keysBtn.addEventListener('click', () => {
    try { if (GAME && GAME.mode === 'paused') GAME.mode = 'keys'; } catch (e) { /* ignore */ }
    keysBtn.blur();
  });

  // never lose a fight while the window is in the background
  window.addEventListener('blur', () => {
    try {
      if (typeof GAME === 'object' && GAME && GAME.mode === 'play') GAME.mode = 'paused';
    } catch (e) { /* ignore */ }
  });
})();

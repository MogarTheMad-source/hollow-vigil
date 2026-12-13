<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-title" content="Hollow Vigil" />
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
<meta name="theme-color" content="#07080c" />
<meta name="description" content="Hollow Vigil - a hard souls-like side-scroller. 13 levels, a boss at the end of each. Your gear is never lost." />
<link rel="manifest" href="manifest.webmanifest" />
<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png" />
<link rel="apple-touch-icon" href="icons/icon-192.png" />
<title>Hollow Vigil</title>
<style>
  :root {
    color-scheme: dark;
    --btn: clamp(58px, 15vmin, 76px);
    --gap: clamp(18px, 4.2vmin, 26px);
    --edge: max(14px, env(safe-area-inset-bottom));
    --side: max(14px, env(safe-area-inset-left));
    --top: max(8px, env(safe-area-inset-top));
  }

  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }

  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    position: fixed;
    inset: 0;
    overscroll-behavior: none;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
    background: #05060a;
    color: #c3cad8;
    font-family: "Courier New", monospace;
  }

  body {
    display: flex;
    align-items: center;
    justify-content: center;
    background: radial-gradient(circle at 50% 18%, #191a24 0%, #05060a 66%);
  }

  #frame {
    position: relative;
    width: min(100vw, calc(100dvh * 16 / 9));
    aspect-ratio: 16 / 9;
    max-height: 100dvh;
    box-shadow: 0 0 0 1px #0b0d13, 0 20px 60px rgba(0, 0, 0, 0.8);
    overflow: hidden;
  }

  #game {
    display: block;
    width: 100%;
    height: 100%;
    image-rendering: pixelated;
    image-rendering: crisp-edges;
    background: #0a0b10;
    touch-action: none;
    cursor: crosshair;
  }

  /* ---------- overlay controls ---------- */
  .pad {
    position: absolute;
    inset: 0;
    display: none;
    pointer-events: none;
    z-index: 12;
  }
  body.has-touch[data-mode="play"] .pad { display: block; }

  .cluster {
    position: absolute;
    bottom: var(--edge);
    display: grid;
    gap: var(--gap);
    pointer-events: none;
  }
  .cluster.left {
    left: var(--side);
    grid-auto-flow: column;
  }
  .cluster.right {
    right: max(14px, env(safe-area-inset-right));
    grid-template-columns: repeat(3, var(--btn));
    row-gap: calc(var(--gap) * 1.25);
  }

  /* portrait: the game band is short, so keep the pad in proportion */
  @media (orientation: portrait) {
    :root {
      --btn: clamp(44px, 11.5vw, 58px);
      --gap: clamp(12px, 3.2vw, 18px);
    }
  }

  .pad button, .hud-btn {
    appearance: none;
    -webkit-appearance: none;
    margin: 0;
    padding: 0;
    border: 1px solid rgba(200, 215, 240, 0.22);
    background: rgba(9, 12, 19, 0.55);
    color: #dfe6f5;
    font-family: inherit;
    font-weight: bold;
    border-radius: 14px;
    display: flex;
    align-items: center;
    justify-content: center;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    pointer-events: auto;
    backdrop-filter: blur(3px);
    -webkit-backdrop-filter: blur(3px);
  }

  .pad button {
    width: var(--btn);
    height: var(--btn);
    font-size: calc(var(--btn) * 0.21);
    letter-spacing: 0.5px;
    line-height: 1;
  }
  .pad button.arrow { font-size: calc(var(--btn) * 0.4); }
  .pad button.primary {
    border-color: rgba(232, 189, 99, 0.45);
    background: rgba(60, 44, 20, 0.55);
    color: #ffe6b0;
  }
  .pad button.pressed,
  .hud-btn.pressed {
    background: rgba(232, 189, 99, 0.3);
    border-color: rgba(232, 189, 99, 0.8);
    transform: scale(0.94);
  }

  .hud-btn {
    position: absolute;
    top: var(--top);
    height: 38px;
    padding: 0 13px;
    font-size: 11px;
    display: none;
    z-index: 14;
    border-radius: 10px;
  }
  .hud-btn.pause { right: max(10px, env(safe-area-inset-right)); }
  .hud-btn.menu { right: calc(max(10px, env(safe-area-inset-right)) + 62px); }
  .hud-btn.spell { right: calc(max(10px, env(safe-area-inset-right)) + 142px); }

  body.has-touch[data-mode="play"] .hud-btn.spell,
  body.has-touch[data-mode="play"] .hud-btn.menu,
  body.has-touch[data-mode="play"] .hud-btn.pause { display: flex; }
  body.has-touch[data-mode="build"] .hud-btn.menu { display: flex; }
  body.has-touch[data-mode="paused"] .hud-btn.pause { display: flex; }

  /* sits in the empty band around the game, so it never covers a control */
  #rotate {
    position: fixed;
    top: calc(env(safe-area-inset-top) + 10px);
    left: 50%;
    transform: translateX(-50%);
    display: none;
    padding: 6px 12px;
    font-size: 11px;
    letter-spacing: 1px;
    color: #8b93a6;
    background: rgba(8, 10, 16, 0.75);
    border: 1px solid #232838;
    border-radius: 999px;
    z-index: 16;
    pointer-events: none;
  }
  body.has-touch[data-mode="play"] #rotate { display: block; }
  @media (orientation: landscape) {
    #rotate { display: none !important; }
  }

  /* ---------- home screen app ---------- */
  #install {
    position: absolute;
    top: var(--top);
    left: var(--side);
    z-index: 15;
    height: 34px;
    padding: 0 13px;
    display: none;
    align-items: center;
    justify-content: center;
    gap: 6px;
    font-family: inherit;
    font-size: 11px;
    font-weight: bold;
    letter-spacing: 1px;
    color: #ffe6b0;
    background: rgba(60, 44, 20, 0.62);
    border: 1px solid rgba(232, 189, 99, 0.55);
    border-radius: 10px;
    backdrop-filter: blur(3px);
    -webkit-backdrop-filter: blur(3px);
    touch-action: manipulation;
  }
  #install.show { display: flex; }
  #install:active { transform: scale(0.95); }
  /* never sit on top of the health bar while playing */
  body[data-mode="play"] #install { display: none !important; }

  #hint {
    position: absolute;
    left: 50%;
    bottom: calc(var(--edge) + 4px);
    transform: translateX(-50%);
    max-width: 88%;
    padding: 7px 12px;
    font-size: 11px;
    line-height: 1.4;
    letter-spacing: 0.5px;
    text-align: center;
    color: #cfd6e6;
    background: rgba(8, 10, 16, 0.88);
    border: 1px solid #232838;
    border-radius: 10px;
    z-index: 17;
    display: none;
  }
  #hint.show { display: block; }

</style>
</head>
<body>
  <div id="frame">
    <canvas id="game" width="640" height="360" tabindex="0"></canvas>

    <button class="hud-btn spell" id="btn-spell" aria-label="Cycle spell">SPELL</button>
    <button class="hud-btn menu" id="btn-menu" aria-label="Armaments">MENU</button>
    <button class="hud-btn pause" id="btn-pause" aria-label="Pause">II</button>

    <div class="pad" aria-hidden="true">
      <div class="cluster left">
        <button class="arrow" id="btn-left" aria-label="Move left">&#9664;</button>
        <button class="arrow" id="btn-right" aria-label="Move right">&#9654;</button>
      </div>
      <div class="cluster right">
        <button id="btn-roll" aria-label="Dodge roll">ROLL</button>
        <button id="btn-cast" aria-label="Cast spell or shoot">CAST</button>
        <button id="btn-flask" aria-label="Drink flask">FLASK</button>
        <button id="btn-jump" aria-label="Jump">JUMP</button>
        <button class="primary" id="btn-attack" aria-label="Attack">ATTACK</button>
        <button id="btn-use" aria-label="Interact">USE</button>
      </div>
    </div>

    <button id="install" type="button" aria-label="Install Hollow Vigil">&#8681; INSTALL</button>
    <div id="hint" role="button" tabindex="0">Install: tap Share, then &#8220;Add to Home Screen&#8221;</div>
  </div>

  <div id="rotate">&#8635; rotate to landscape</div>

  <script src="js/core.js"></script>
  <script src="js/items.js"></script>
  <script src="js/world.js"></script>
  <script src="js/entities.js"></script>
  <script src="js/pit.js"></script>
  <script src="js/main.js"></script>
  <script src="js/terrain.js"></script>
  <script src="js/art.js"></script>
  <script src="js/art2.js"></script>
  <script src="js/weaponskin.js"></script>
  <script src="js/art3.js"></script>
  <script src="js/itemart.js"></script>
  <script src="js/packs.js"></script>
  <script src="js/shop.js"></script>
  <script src="js/bosshud.js"></script>
  <script src="js/touch.js"></script>
  <script src="js/keymap.js"></script>
  <script src="js/menu.js"></script>
  <script src="js/runs.js"></script>
  <script src="js/theme.js"></script>
  <script src="js/pc.js"></script>
  <script src="js/gamepad.js"></script>
  <script src="js/rift.js"></script>
  <script src="js/past.js"></script>
  <script src="js/firearms.js"></script>
  <script src="js/terminator.js"></script>
  <script src="js/backdrops.js"></script>
  <script src="js/spells.js"></script>
  <script src="js/heaven.js"></script>
  <script src="js/valhalla.js"></script>
  <script src="js/quips.js"></script>
  <script src="js/helmets.js"></script>
  <script src="js/name.js"></script>
  <script src="js/save.js"></script>
  <script src="https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js"></script>
  <script src="js/coop.js"></script>
  <script src="js/party4.js"></script>
  <script src="js/hazards.js"></script>
  <script src="js/summon.js"></script>
  <script src="js/companionhp.js"></script>
  <script src="js/devmenu.js"></script>
  <script src="js/eventtest.js"></script>
  <script src="js/padtype.js"></script>
  <script>
    // The event diagnostic must wrap every event module, and those modules are
    // added after the page is parsed: it loads last, when the page is ready.
    (function () {
      function add() {
        try {
          if (document.querySelector('script[src="js/eventdiag.js"]')) return;
          var s = document.createElement('script');
          s.src = 'js/eventdiag.js';
          document.body.appendChild(s);
        } catch (e) { /* no page */ }
      }
      if (document.readyState === 'complete') add();
      else window.addEventListener('load', add);
    })();
  </script>

  <script>
    // Home screen app: install button, iPhone hint, offline cache.
    (function () {
      var installBtn = document.getElementById('install');
      var hint = document.getElementById('hint');
      var installPrompt = null;

      window.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault();
        installPrompt = e;
        if (installBtn) installBtn.classList.add('show');
      });

      window.addEventListener('appinstalled', function () {
        installPrompt = null;
        if (installBtn) installBtn.classList.remove('show');
        if (hint) hint.classList.remove('show');
      });

      if (installBtn) {
        installBtn.addEventListener('click', function () {
          if (!installPrompt) return;
          installPrompt.prompt();
          installPrompt.userChoice.then(function () {
            installPrompt = null;
            installBtn.classList.remove('show');
          }).catch(function () {});
        });
      }

      function installed() {
        return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
          || window.navigator.standalone === true;
      }

      // iPhone and iPad have no install prompt: point at the Share sheet, once.
      var ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
      if (hint && ios && !installed()) {
        var seen = true;
        try { seen = localStorage.getItem('hv-install-hint') === '1'; } catch (err) {}
        if (!seen) {
          setTimeout(function () { hint.classList.add('show'); }, 2500);
          setTimeout(function () { hint.classList.remove('show'); }, 16000);
          hint.addEventListener('click', function () {
            hint.classList.remove('show');
            try { localStorage.setItem('hv-install-hint', '1'); } catch (err) {}
          });
        }
      }

      if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
          navigator.serviceWorker.register('sw.js').catch(function () {});
        });
      }
    })();
  </script>
</body>
</html>

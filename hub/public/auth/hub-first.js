'use strict';

// /auth/home FIRST LOOK, FIRST FILES: loaded from the <head> of the Hub page (the Hub's index.html). Two jobs, both so
// that a signed-in person waits less; neither reads or knows anything about the person:
//   1. Before the first paint: which frame the page's first look draws (data-hub-first on <html>: 'home', the strip of
//      signs alone; 'area', the strip and the open menu beside it) and how much room it leaves for the notice row. The look
//      itself is markup in #root and hub/src/shell/firstLook.css; the app's first render replaces it.
//   2. Once the program's large file has arrived: the files of the page the address names (ahead, below).
// External, not inline: the page's CSP (script-src 'self').
(function () {
  // The first page is the overview (#/overview), whose id is 'home'; the bare address of the Bots leads there too
  // (hub/src/kit/firstPage.ts). The common old addresses of the plans lead to Plans (hub/src/kit/plansAddress.ts).
  var shown = location.hash.replace(/^#\/*/, '').split(/[\/?#]/)[0];
  if (shown === 'overview' || /^#\/*bots\/*$/.test(location.hash)) shown = 'home';
  if (shown === 'billing') {
    try {
      var q = new URLSearchParams(location.hash.split('#')[1].split('?')[1] || '');
      var has = function (k) { return q.has(k); };
      if (q.get('view') === 'plans' || (!q.get('view') && !['checkout', 'sheet', 'extend', 'termSwitch'].some(has)
        && ['plan', 'sub', 'get', 'term'].some(has))) shown = 'plans';
    } catch (e) { /* Billing */ }
  }
  var view = shown;
  if (!view) { try { view = new URLSearchParams(location.search).get('view') || ''; } catch (e) { /* the first page */ } }
  // These have no list beside the strip (hub/src/shell/areas.ts standsAlone); the first page has it from this window
  // width on (OVERVIEW_BESIDE of hub/src/shell/AppShell.tsx).
  var alone = view === 'board' || view === 'notifications' || view === 'notify' || view === 'plans';
  if (!view || view === 'home') { try { alone = !matchMedia('(min-width: 1440px)').matches; } catch (e) { alone = true; } }
  var folded = false;
  try { folded = JSON.parse(localStorage.getItem('hub.v3.shell') || '{}').collapsed === true; } catch (e) { /* the default */ }
  document.documentElement.setAttribute('data-hub-first', alone || folded ? 'home' : 'area');
  // The notice row (hub/src/shell/notices.tsx) stands above the top bar from the app's first render on when a notice is
  // known from the last visit. Its height was kept with the window width it was measured at: the frame leaves that room, so
  // nothing moves down when the app takes its place.
  try {
    var room = JSON.parse(localStorage.getItem('hub.v3.notice_room') || 'null');
    if (room && room.w === window.innerWidth && typeof room.h === 'number' && room.h > 0 && room.h < 400) document.documentElement.style.setProperty('--first-room', room.h + 'px');
  } catch (e) { /* no room */ }

  // While the program's large file is read and run nothing else would be on its way. The same links
  // hub/src/app/pageChunks.ts makes, which passes over those that stand; several at once, since the page answers no
  // event while the program starts. Not in a frame, as there.
  function ahead() {
    if (window.top !== window) return;
    var map, files;
    try {
      map = JSON.parse(document.getElementById('hub-page-chunks').textContent);
      files = map.pages[shown || 'home'].map(function (n) { return map.files[n]; });
    } catch (e) { return; }
    if (map.base !== '/auth/hub/assets/') return;
    function next() {
      var name = files.shift();
      if (!name) return;
      if (!/^[\w.-]+\.(js|css)$/.test(name) || document.querySelector('link[href="' + map.base + name + '"]')) { next(); return; }
      var link = document.createElement('link');
      var css = /\.css$/.test(name);
      link.rel = css ? 'preload' : 'modulepreload';
      if (css) link.as = 'style';
      link.crossOrigin = '';
      link.fetchPriority = 'low';
      link.href = map.base + name;
      link.addEventListener('load', next);
      link.addEventListener('error', next);
      document.head.appendChild(link);
    }
    for (var i = 0; i < 10; i++) next();
  }

  document.addEventListener('load', function big(e) {
    if (!e.target || e.target.rel !== 'modulepreload' || !/\/assets\/boot-[\w-]+\.js$/.test(e.target.href)) return;
    document.removeEventListener('load', big, true);
    ahead();
  }, true);
})();

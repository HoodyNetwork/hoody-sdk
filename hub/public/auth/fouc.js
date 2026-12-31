// FOUC prevention — runs synchronously before CSS to set data attributes
// Parses GET params: ?theme=, ?colorScheme=, ?font=, ?lang=, ?perf=
(function(){
  var p = new URLSearchParams(location.search);
  var d = document.documentElement;

  // Theme (lowercase, fallback to oc-1)
  var th = (p.get('theme') || 'oc-1').toLowerCase();
  if (/^[a-zA-Z0-9_-]+$/.test(th)) {
    d.dataset.theme = th;
  } else {
    d.dataset.theme = 'oc-1';
  }

  // Color scheme
  var cs = p.get('colorScheme') || 'dark';
  if (/^(light|dark|system)$/.test(cs)) {
    if (cs === 'system') {
      cs = (typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme:dark)').matches) ? 'dark' : 'light';
    }
    d.dataset.colorScheme = cs;
  } else {
    d.dataset.colorScheme = 'dark';
  }

  // The new Hub's Look (device preferences, localStorage only, never a cookie): data-hx-theme light|dark
  // (hub_theme_v1 light|dark|system; missing or anything else is system, the default: the device's
  // prefers-color-scheme) and data-hx-hl, the accent set (hub_hl_v1; yellow, the
  // default, sets no attribute) and data-hx-look, the look picked under Style (hub_look_v1; nothing saved, or
  // anything that is no look on offer, is objects, the default; hoody sets no attribute). Set here so the first paint
  // already has them; the Hub then follows a change of the device's scheme while the choice is system
  // (hub/src/shell/prefs.ts).
  var ht = null, hl = null, lk = null;
  try { ht = localStorage.getItem('hub_theme_v1'); hl = localStorage.getItem('hub_hl_v1'); lk = localStorage.getItem('hub_look_v1'); } catch (e) {}
  // A reset to the default Hub (a hub-theme=default field, any one of them when the key repeats, in the query before '#'
  // or in the hash route's own query; the Hub's shell/resetLoad.ts reads the same fields the same way and takes them out
  // of the address): the first paint is the default look, not the saved one, so no personal look flashes. The saved look and
  // accent are skipped, not cleared; the light/dark choice is the device's and stays. The route ends at its own anchor
  // (#/billing?view=plans#plans): the anchor's text is never read.
  var route = location.hash.slice(1).split('#')[0], hashAt = route.indexOf('?');
  var reset = p.getAll('hub-theme').indexOf('default') >= 0
    || (hashAt >= 0 && new URLSearchParams(route.slice(hashAt + 1)).getAll('hub-theme').indexOf('default') >= 0);
  if (reset) { hl = null; lk = null; }
  if (ht !== 'light' && ht !== 'dark') ht = (typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  d.setAttribute('data-hx-theme', ht);
  if (/^(mint|sky|coral|lilac|chalk)$/.test(hl || '')) d.setAttribute('data-hx-hl', hl);
  // The looks a built Hub offers that have a stylesheet, the default first (OFFERED of hub/src/shell/looks.ts: a look
  // joins with its stylesheet; one held back while it is redone, HELD_LOOKS, is not drawn here either). hoody has none.
  var looks = ['objects', 'precise', 'ink', 'tonal', 'studio', 'console', 'paper', 'aurora', 'swiss'];
  // Those that stand on studio (SKINS there): drawn with studio's name, and their own in data-hx-skin.
  var skins = ['objects', 'precise', 'ink', 'tonal'];
  if (lk !== 'hoody') {
    if (!lk || looks.indexOf(lk) < 0) lk = looks[0];
    d.setAttribute('data-hx-look', skins.indexOf(lk) >= 0 ? 'studio' : lk);
    if (skins.indexOf(lk) >= 0) d.setAttribute('data-hx-skin', lk);
  }
  // A person's own colors for the look objects (hub/src/kit/look/tuneSheet.ts): the grounds of the first frame, kept in
  // hub_look_ground_v1 as six colors with a space between: page, strip and fill for light, then for dark; anything else is
  // ignored, and the look's stylesheet has the default's. Only the first paint has them from here, the Hub takes them off
  // again when it draws the colors itself. Left out by a reset, like the look.
  if (lk === 'objects' && !reset) {
    var gr = '';
    try { gr = localStorage.getItem('hub_look_ground_v1') || ''; } catch (e) {}
    if (/^#[0-9a-f]{6}( #[0-9a-f]{6}){5}$/.test(gr)) {
      gr = gr.split(' ').slice(ht === 'light' ? 0 : 3);
      d.style.setProperty('--hx-bg', gr[0]);
      d.style.setProperty('--strip-bg', gr[1]);
      d.style.setProperty('--hx-fill', gr[2]);
    }
  }

  // Performance mode (hub/src/kit/perf.ts): hub_perf_v1 "1" sets data-hx-perf="on" before the first paint.
  // ?perf=1 / ?perf=0 (exactly) on any address stores or clears it first, then leaves the address (only that param;
  // the path, the other params and the hash stay). Any other value is ignored and left as it is.
  var pf = p.get('perf'), po = null;
  if (pf === '1' || pf === '0') {
    try { if (pf === '1') localStorage.setItem('hub_perf_v1', '1'); else localStorage.removeItem('hub_perf_v1'); } catch (e) {}
    po = pf === '1';
    try {
      // Only the perf pairs leave; every other pair keeps its text exactly as typed (shared.js reads the raw query
      // with no decoding), so the query is cut as text, never re-encoded.
      var qs = location.search.replace(/^\?/, '').split('&').filter(function (x) { return x.split('=')[0] !== 'perf'; }).join('&');
      history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    } catch (e) {}
  }
  if (po === null) { try { po = localStorage.getItem('hub_perf_v1') === '1'; } catch (e) { po = false; } }
  if (po) d.setAttribute('data-hx-perf', 'on');

  // Font
  var fn = p.get('font');
  if (fn && fn.length <= 64 && /^[a-zA-Z0-9 _-]+$/.test(fn)) {
    d.dataset.font = fn;
    d.style.setProperty('--font-family-sans', '"' + fn + '", "Inter", "Inter Fallback"');
  }

  // Language. One rule for the sign-in pages and the Hub (hub/src/kit/lang.ts reads the same two keys):
  //   a choice made in the Hub's language menu (hub.v3.lang)  >  a link's ?lang= (kept in hub.v3.lang_link)
  //   >  English. The browser's languages are not asked (followBrowser below is off; on, they come before English).
  // ?lang= takes a Hub language (en ar de es fr id it ja ko pt-BR tr zh-Hans; any case, _ for -) or the sign-in codes
  // br and zh. Such a value is stored and leaves the address at once (only that pair: the path, every other pair as
  // typed and the hash stay), so the next page and the Hub read it from storage. A newer link replaces an older one,
  // never a choice made in the menu. A page opened as a file keeps the pair: its storage does not outlive a reload.
  // Any other value (a code the sign-in pages once had, like ru, too) is no language: nothing stored, never shown,
  // never put into an attribute, and the pair leaves the address the same way.
  var hubLangs = ['en','ar','de','es','fr','id','it','ja','ko','pt-BR','tr','zh-Hans'];
  // The sign-in pages' own dictionaries (i18n.js): the Hub's twelve languages, two of them under these codes.
  var signInCode = { 'pt-BR': 'br', 'zh-Hans': 'zh' };
  // Whether a page with no menu choice and no link takes the browser's language. Off: such a page is in English.
  var followBrowser = false;
  function hubLang(v) {
    if (typeof v !== 'string' || v.length > 16) return null;
    var k = v.toLowerCase().replace(/_/g, '-');
    if (k === 'br') return 'pt-BR';
    if (k === 'zh') return 'zh-Hans';
    for (var i = 0; i < hubLangs.length; i++) if (hubLangs[i].toLowerCase() === k) return hubLangs[i];
    return null;
  }
  function kept(key) {
    var v = null;
    try { v = localStorage.getItem(key); } catch (e) {}
    return hubLangs.indexOf(v) !== -1 ? v : null;
  }
  // The first browser language the Hub has. Any Portuguese reads pt-BR; Chinese reads zh-Hans unless it asks for
  // Traditional.
  function browserLang() {
    var list = [];
    try { list = (navigator.languages && navigator.languages.length) ? navigator.languages : (navigator.language ? [navigator.language] : []); } catch (e) {}
    for (var i = 0; i < list.length; i++) {
      if (typeof list[i] !== 'string') continue;
      var parts = list[i].trim().toLowerCase().split(/[-_]/), found = null;
      var rest = parts.slice(1);
      if (parts[0] === 'zh') found = (rest.indexOf('hant') !== -1 || rest.indexOf('tw') !== -1 || rest.indexOf('hk') !== -1 || rest.indexOf('mo') !== -1) ? null : 'zh-Hans';
      else if (parts[0] === 'pt') found = 'pt-BR';
      else found = hubLangs.indexOf(parts[0]) !== -1 ? parts[0] : null;
      if (found) return found;
    }
    return null;
  }
  // A field of the query whose key reads "lang" once decoded, as the reader below decodes it (so `%6cang=fr` is the
  // language too, here and in the Hub's own editor of the address, hub/src/kit/chooseLanguage.ts).
  function isLangField(x) {
    var k = x.split('=')[0];
    try { k = decodeURIComponent(k.replace(/\+/g, ' ')); } catch (e) {}
    return k === 'lang';
  }
  var menu = kept('hub.v3.lang');
  var asked = p.get('lang');
  var link = hubLang(asked);
  if (asked !== null && location.protocol !== 'file:') {
    // A value that is no language has nothing to carry: it leaves the address, and nothing is stored.
    var held = !link;
    if (link) { try { localStorage.setItem('hub.v3.lang_link', link); held = localStorage.getItem('hub.v3.lang_link') === link; } catch (e) {} }
    // A language leaves the address only once it is in storage (where storage is refused the address keeps carrying it).
    if (held) {
      try {
        // Only the language fields are cut out of the address as it was written: every other field (an empty one
        // too), their order and the fragment (a bare "#" too) keep their exact characters.
        var href = String(location.href), hAt = href.indexOf('#');
        var frag = hAt < 0 ? '' : href.slice(hAt), rest = hAt < 0 ? href : href.slice(0, hAt), qAt = rest.indexOf('?');
        if (qAt >= 0) {
          var others = rest.slice(qAt + 1).split('&').filter(function (x) { return !isLangField(x); });
          history.replaceState(history.state, '', rest.slice(0, qAt) + (others.length ? '?' + others.join('&') : '') + frag);
        }
      } catch (e) {}
    }
  }
  var tag = menu || link || kept('hub.v3.lang_link') || (followBrowser ? browserLang() : null) || 'en';
  var lang = signInCode[tag] || tag;
  // BCP-47 mapping for html lang attribute
  var bcp47 = { br: 'pt-BR' };
  d.lang = bcp47[lang] || lang;
  if (lang === 'ar') d.dir = 'rtl';
  // Store internal lang code for i18n dict lookup
  window._hoodyInitialLang = lang;
})();

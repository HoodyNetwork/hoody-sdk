'use strict';

// /auth/home FIRST READS: loaded from the <head> of the Hub page (the Hub's index.html), right after the shared.js tag.
// As soon as shared.js has run, the reads every start needs are sent, while the Hub's program is still loading. The Hub
// takes each answer once (hub/src/core/firstReads.ts) instead of asking again.
//
// An early read is only a head start, never a decision:
//   - only for an account session whose token is good for a while yet, in a page that is not framed. A token near its
//     end, a token session, a tab without a session: nothing is sent, the Hub asks as it always did.
//   - it is sent with that token as the call's own bearer, so shared.js never renews, clears or replaces the stored
//     session for it. A refusal or a failure is dropped: the Hub then asks itself, and its own rules for a 401, a
//     renewal, maintenance and a lost connection apply to that call alone.
//   - each answer carries the user and the session it was asked for. It stays in this page's memory, is stored and
//     logged nowhere, and what the Hub has not taken after KEEP_MS is dropped.
// External, not inline: the page's CSP (script-src 'self').
(function () {
  var FRESH_MS = 120000; // the token must be good for this much longer
  var KEEP_MS = 15000; // hub/src/core/firstReads.ts FIRST_READ_MS: change both together. An early read has this long too

  function goodFor(token) {
    try {
      var part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      var exp = JSON.parse(atob(part)).exp;
      return typeof exp === 'number' ? exp * 1000 - Date.now() : 0;
    } catch (e) { return 0; }
  }

  // The first page is the overview (#/overview), whose id is 'home'; the bare address of the Bots leads there too
  // (hub/src/kit/firstPage.ts).
  function onHome() {
    if (/^#\/*bots\/*$/.test(location.hash)) return true;
    var view = location.hash.replace(/^#\/*/, '').split(/[\/?#]/)[0];
    if (!view) { try { view = new URLSearchParams(location.search).get('view') || ''; } catch (e) { /* the first page */ } }
    return !view || view === 'home' || view === 'overview';
  }

  function start() {
    var s, realm;
    try {
      if (typeof storedSession !== 'function' || typeof apiCall !== 'function' || isFramedPage()) return;
      s = storedSession();
      realm = localStorage.getItem('hub_realm_v1');
    } catch (e) { return; }
    if (!s || s.kind !== 'account' || goodFor(s.bearer) < FRESH_MS) return;

    var held = { uid: s.uid, sid: s.sid, reads: Object.create(null) };
    function ask(path) {
      var answer = apiCall('GET', path, undefined, s.bearer, undefined, { timeoutMs: KEEP_MS });
      answer.catch(function () { /* the Hub asks again by itself */ });
      held.reads[path] = { at: Date.now(), answer: answer };
      return answer;
    }
    window.HubFirst = held;
    setTimeout(function () { if (window.HubFirst === held) delete window.HubFirst; }, KEEP_MS);

    var me = ask('/users/auth/me');
    // With one realm chosen the lists are read from that realm's own address: only the Hub knows it.
    if (realm) return;
    ask('/computers?page=1&limit=100');
    if (!onHome()) return;
    // What Home shows beside the computers, once the account is known to be let in, and still the one signed in.
    me.then(function () {
      var now = storedSession();
      if (window.HubFirst !== held || !now || now.uid !== s.uid || now.sid !== s.sid) return;
      ask('/wallet/balances');
      ask('/users/me/free-ai-usage');
    }).catch(function () { /* nothing more is asked */ });
  }

  var tag = document.querySelector('script[src^="/auth/shared.js"]');
  if (tag) tag.addEventListener('load', start);
})();

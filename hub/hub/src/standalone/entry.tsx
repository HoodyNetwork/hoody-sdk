// The standalone Hub's entry (hub:build-single). The page is one HTML file: the memory-only guard for file:// pages
// (fileMemory.ts), shared.js and the other auth scripts run inline before this module, and <html data-hub-standalone>
// turns on shared.js's standalone rules (origin.ts).
// boot.ts decides once, before anything renders: the Hub itself (app/main.tsx, exactly as served) or the sign-in
// card. The Hub is loaded only with a Hoody named and a session stored, so its live boot never meets a page without
// a session; a session that ends later reloads this page (core/lifecycle.ts), which then shows the first-run screen.
// A Hub opened from a saved session first reads the Hoody's file floor (appStart.ts); a file below it never loads the Hub.
// The same read names the file that Hoody offers: a newer one is kept for the shell's notice (offerHubFile).
// Right before the Hub loads, a second CSP narrows connections and frames to that Hoody's hosts (runtimeCsp.ts); the
// sign-in screen never gets it.
// After a sign-in the page reloads into the Hub; a page that keeps everything in memory (opened as a file) opens it in
// place instead, since a reload would drop the sign-in it just made.
import '@kit/tokens.css';
import '@kit/night.css';
import '@kit/base.css';
import '@kit/pro/screens.css';
// The looks (shell/looks.ts), as app/main.tsx loads them: the sign-in card paints in the stored look too.
import '@kit/themes/console.css';
import '@kit/themes/paper.css';
import '@kit/themes/aurora.css';
import '@kit/themes/swiss.css';
import '@kit/themes/studio.css';
import '@kit/themes/fresh.css';
import '@kit/themes/objects.css';
import '@kit/themes/precise.css';
import '@kit/themes/ink.css';
import '@kit/themes/tonal.css';
import '@kit/looks.after.css';
import '@kit/skins.css';
import '@kit/pro/pro.css';
import { offerHubFile, readHubConfig } from '@core/origin';
import { startApp } from './appStart';
import { decideStart, type Start } from './boot';
import { fileMemoryState } from './fileMemory';
import { withRuntimeCsp } from './runtimeCsp';
import { bootPageLanguage } from './language';

async function show(start: Start): Promise<void> {
  if (start.kind === 'app') {
    // The Hoody's file floor first (appStart.ts): below it the old-file screen shows and the Hub never loads, with
    // the session kept.
    await startApp(start.api, {
      read: readHubConfig,
      // The second CSP (runtimeCsp.ts) goes in right before the Hub's import, never on the sign-in screen.
      loadHub: withRuntimeCsp(start.api, () => import('../app/main')),
      showOld: (floor) => { void import('./OldFile').then((m) => { m.mountOldFile(floor, start.api.origin); }); },
      // A newer file on the same Hoody: kept for the shell's notice, for this page load only.
      offer: offerHubFile,
    });
    return;
  }
  const { mountFirstRun } = await import('./FirstRun');
  const root = mountFirstRun(start, () => {
    if (fileMemoryState() !== 'on') {
      window.location.reload();
      return;
    }
    root?.unmount();
    void show(decideStart());
  });
}

// The language first (language.ts): the first-run screen and the Hub read their strings after it.
await bootPageLanguage();
await show(decideStart());

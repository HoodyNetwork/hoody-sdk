// Hub v3 entry: global styles, page discovery, router, @core boot (fixtures or live), then mount.
import '@kit/tokens.css';
import '@kit/night.css';
import '@kit/base.css';
import '@kit/pro/screens.css';
// The looks (shell/looks.ts): each kit/themes/<name>.css after tokens.css, then the conditions set again over them.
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
import '../shell/firstLook.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { lockHost, queryClient } from '@core';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { I18nProvider } from 'react-aria-components';
import { createRoot } from 'react-dom/client';
import { bootCore } from './core-boot';
import { adoptInjectedStyles } from './csp-styles';
import { DevToolbar } from './DevToolbar';
import { installTitleTips } from '../kit/overlays/titleTips';
import { discoverPages, visiblePages } from './pages';
import { registerPageResolver } from './page-resolver';
import { preloadFirstPage } from './pageChunks';
import { buildRouter } from './router';
import { textsFirst } from './textsFirst';
import { askEngineReady } from '../ask';
import { adoptViewParam } from '../shell/hubUrl';
import { LockRoot } from '../shell/LockRoot';
import { MaintenanceBoot } from '../shell/Maintenance';
import { startPrefs } from '../shell/prefs';
import { adoptResetParam, isResetLoad } from '../shell/resetLoad';
import { recordReadyThemes } from '../shell/readyTheme';
import { startLastModelVault } from '../shell/lastModelVault';
import { startThemeSwitch } from '../shell/themeSwitch';
import { provideDashboards } from '@core/dashboards';
import { startHubThemes } from '@core/hubThemes';
import { createDashboardStore } from '../shell/myDashboards';
import { installThemeApply } from '../shell/themePreview';
import { installStaleChunk } from '../shell/staleChunk';
import { startBarRoom } from '@kit/barRoom';
import { installRowPull } from '@kit/controls/rowPull';
import { hubLocale } from '@kit/lang';
import { startTune, tuneOfText } from '@kit/look/tuneSheet';
import { installFirstKeyMark } from '@kit/overlays/firstKey';
import { installTransitionCancelFix } from '@kit/overlays/transitionCancel';
import { installTypingStays } from '@kit/overlays/typingStays';

declare global {
  interface Window {
    HubBootGate?: { reveal: () => void };
  }
}

// First of all, in Safari only: the pages' texts, before any page is asked for (app/textsFirst.ts).
await textsFirst();

// Before anything renders: React Aria's run-time <style> elements become CSP-safe sheets.
if (!__HUB_FIXTURES__) adoptInjectedStyles();
// Before anything renders: React Aria's focus moves never wait forever on a cancelled transition.
installTransitionCancelFix();
// Before anything renders: a focus moved by code draws no box until this page's first key.
installFirstKeyMark();
// A frame that finishes loading never keeps the keyboard of a person who types somewhere else.
installTypingStays();
installRowPull();
// Before anything renders: the room this browser's scroll bars take, for the boxes that keep it.
startBarRoom();

const hosted =
  false;

// Reset to the default Hub: `?hub-theme=default`, before `#` or in the hash route's own query, sets
// the in-memory resetLoad flag and leaves the address (only that field), BEFORE any theme or custom preference is read
// (startPrefs below is the first read; no module reads one at load). Nothing is stored.
adoptResetParam();
// The account's ready-made theme, projected by the boot below (core/lifecycle.ts), recorded and drawn by the shell;
// switching it, and a signed-in page's read of it on focus and online (shell/themeSwitch.ts).
recordReadyThemes();
startThemeSwitch();
// The person's own themes and dashboards (core/hubThemes.ts): one small read once an account is shown.
if (__HUB_DESIGNER__) {
  startHubThemes();
  provideDashboards(createDashboardStore());
}
// The model chosen last goes with the person to their other browsers (shell/lastModelVault.ts).
startLastModelVault();
// The theme apply seam (core/themeApply.ts): a theme editor previews in this shell through it.
installThemeApply();

const query = new URLSearchParams(window.location.search);

// The theme and the look before anything renders (shell/prefs.ts startPrefs): fixtures take ?theme=light|dark and
// ?look=<name>, a built Hub draws the saved look again over a cached older fouc.js.
startPrefs({ fixtures: __HUB_FIXTURES__, theme: query.get('theme'), look: query.get('look') });
// The person's own colors of the look Objects over it (kit/look/tuneSheet.ts); fixtures take ?colors=<seven numbers>.
startTune(isResetLoad() ? 'default' : __HUB_FIXTURES__ ? tuneOfText(query.get('colors')) : null);
// The three softer nights, to choose from (kit/night.css): ?night=slate|ink|graphite|before, in the preview only.
const night = __HUB_FIXTURES__ ? query.get('night') : null;
if (night) document.documentElement.setAttribute('data-hx-night', night);

const { pages, problems } = discoverPages();
if (problems.length > 0) console.error('hub: pages left out', problems);

const visible = visiblePages(pages, {
  preview: query.get('preview') === '1',
  only: __HUB_PAGE__,
  fixtures: __HUB_FIXTURES__,
});

// A deep link through sign-in (?view=, which the login pages forward) becomes the v3 route before
// the router reads the location.
if (!hosted) adoptViewParam(visible);

// Error details name a page by its title and link (core keeps only the id).
registerPageResolver(visible);

const router = buildRouter(visible, { queryClient });

// A lazy chunk a deploy removed: the "Hub was updated" notice with Reload; the person decides, nothing reloads by itself.
installStaleChunk();

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof buildRouter>;
  }
}

const root = document.getElementById('root');
// The page the address names starts loading now, while @core boots (a built Hub only; app/pageChunks.ts).
if (!hosted) preloadFirstPage(visible);
// Ask's engines and the providers pages reach them through are their own chunk (ask/index.ts askEngineReady), loading since
// the boot chunk ran: the first render waits for it as for @core, so no page or shell part draws without them. A chunk that
// does not arrive leaves Ask without its engines (the shell's notice says so when a deploy removed it); the Hub still draws.
const [boot] = hosted ? [await bootCore([])] : await Promise.all([bootCore(visible.map((p) => p.id)), askEngineReady().catch(() => undefined)]);
if (root && (boot === 'render' || boot === 'maintenance')) {
  // Every plain title= shows as the Hub's own hover, on every page.
  installTitleTips();
  // The lock host's own root first: a tab that boots locked shows the lock screen, never the app.
  const host = lockHost();
  if (host)
    createRoot(host).render(
      <StrictMode>
        <I18nProvider locale={hubLocale()}>
          <LockRoot />
        </I18nProvider>
      </StrictMode>,
    );
  createRoot(root).render(
    <StrictMode>
      {/* The kit's controls follow the Hub's language (arrow keys and popover sides in a right-to-left one), not the browser's. */}
      <I18nProvider locale={hubLocale()}>
        {/* During maintenance only the panel mounts, so no page starts a query. */}
        {boot === 'maintenance' ? <MaintenanceBoot /> : (
          <QueryClientProvider client={queryClient}>
            {
              <RouterProvider router={router} />
            }
            {!hosted && __HUB_FIXTURES__ && query.get('fxbar') !== '0' && <DevToolbar pages={visible} />}
          </QueryClientProvider>
        )}
      </I18nProvider>
    </StrictMode>,
  );
  window.HubBootGate?.reveal();
}

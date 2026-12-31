// Device preferences of the shell: sidebar expanded/rail, theme and look. Stored per device in
// localStorage only, never a cookie, a server or the account (best effort; refused storage only means
// the choice isn't remembered). The theme key is hub_theme_v1 and the look key hub_look_v1, which fouc.js reads
// before the first paint. The Ask dock's state lives in @kit/ask (pages open it too).
import { useSyncExternalStore } from 'react';
import { themePreviewLive } from '@core/themeApply';
import { DEFAULT_LOOK, lookMarks, lookOf, type LookName } from './looks';
import { isResetLoad } from './resetLoad';

/** The theme drawn (data-hx-theme). */
export type Theme = 'light' | 'dark';
/** The theme chosen: System (the default) follows the device's prefers-color-scheme, live. */
export type ThemeChoice = Theme | 'system';

interface Prefs {
  /** The user's choice; undefined = the viewport default (rail below 1280). */
  collapsed: boolean | undefined;
  branches?: Record<string, string[]>;
  /** The theme drawn now. */
  theme: Theme;
  /** The theme chosen: a saved light or dark, else system (nothing saved, or anything else saved). */
  choice: ThemeChoice;
  /** The look (shell/looks.ts): a saved offered look, else the default (nothing saved, or anything else saved). */
  look: LookName;
}

const KEY = 'hub.v3.shell';
const THEME_KEY = 'hub_theme_v1';
const LOOK_KEY = 'hub_look_v1';
const DARK = '(prefers-color-scheme: dark)';

function savedLook(): LookName {
  try {
    return lookOf(window.localStorage.getItem(LOOK_KEY));
  } catch {
    return DEFAULT_LOOK;
  }
}

function savedChoice(): ThemeChoice {
  try {
    const v = window.localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}
function deviceTheme(): Theme {
  return typeof window.matchMedia === 'function' && window.matchMedia(DARK).matches ? 'dark' : 'light';
}
const drawn = (choice: ThemeChoice): Theme => (choice === 'system' ? deviceTheme() : choice);

function read(): Prefs {
  let collapsed: boolean | undefined;
  const branches: Record<string, string[]> = Object.create(null);
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as { collapsed?: unknown; branches?: unknown };
    collapsed = typeof raw.collapsed === 'boolean' ? raw.collapsed : undefined;
    if (raw.branches && typeof raw.branches === 'object') {
      for (const [owner, ids] of Object.entries(raw.branches)) {
        if (Array.isArray(ids)) branches[owner] = ids.filter((id) => typeof id === 'string');
      }
    }
  } catch {
    /* defaults */
  }
  const choice = savedChoice();
  // A reset load (?hub-theme=default, shell/resetLoad.ts) draws the default look, whatever is saved; nothing is stored.
  return { collapsed, branches, theme: drawn(choice), choice, look: isResetLoad() ? DEFAULT_LOOK : savedLook() };
}

let prefs: Prefs = { collapsed: undefined, theme: 'light', choice: 'system', look: DEFAULT_LOOK };
// No read at module load: app/main.tsx settles the reset flag first, then startPrefs (or the first
// subscriber) reads the saved preferences once.
let loaded = typeof window === 'undefined';
// The device's scheme at page load (a media query, no stored choice): a System choice starts from it, so the first
// subscriber's catch-up (watchDevice) still draws a switch made between the page load and that read.
const loadScheme: Theme | null = typeof window === 'undefined' ? null : deviceTheme();
function ensure(): Prefs {
  if (!loaded) {
    loaded = true;
    prefs = read();
    if (prefs.choice === 'system' && loadScheme) prefs.theme = loadScheme;
  }
  return prefs;
}
// A fixture's ?theme= (main.tsx): drawn as given, the device's scheme not followed, nothing saved.
let pinned = false;
const listeners = new Set<() => void>();

// The name a theme's own look is drawn under (kit/theme/look/sheet.ts), over the person's Style while it draws.
let ownLook: string | null = null;

/** The look on <html>: data-hx-look names it, data-hx-skin too for one that stands on another (looks.ts SKINS); the base
 *  look (hoody: kit/tokens.css alone) sets none. */
function drawLook(): void {
  const root = document.documentElement;
  const { look, skin } = lookMarks(ownLook ?? prefs.look);
  for (const [name, value] of [['data-hx-look', look], ['data-hx-skin', skin]] as const) {
    if (value === null) root.removeAttribute(name);
    else root.setAttribute(name, value);
  }
}
/** Draws a theme's own look over the person's Style, or the Style again (null). Nothing is saved, and a Style picked
 *  meanwhile is kept for later (shell/ownLook.ts). */
export function setOwnLook(name: string | null): void {
  ensure();
  ownLook = name;
  drawLook();
}

function draw(): void {
  document.documentElement.setAttribute('data-hx-theme', prefs.theme);
  drawLook();
  for (const l of listeners) l();
}

function commit(next: Partial<Pick<Prefs, 'collapsed' | 'branches' | 'choice' | 'look'>>): void {
  // While a theme preview draws, no preference changes (core/themeApply.ts): a look only tried leaves no trace.
  if (themePreviewLive()) return;
  prefs = { ...ensure(), ...next };
  if (next.choice) prefs.theme = drawn(next.choice);
  try {
    // A look pick writes the look key only: another tab's sidebar choice in KEY is left as it is.
    if (!next.look) window.localStorage.setItem(KEY, JSON.stringify({ collapsed: prefs.collapsed, branches: prefs.branches }));
    if (next.choice) window.localStorage.setItem(THEME_KEY, next.choice);
    if (next.look) window.localStorage.setItem(LOOK_KEY, next.look);
  } catch {
    /* not remembered */
  }
  if (next.choice) {
    pinned = false;
    draw();
  } else if (next.look) {
    drawLook();
    for (const l of listeners) l();
  } else for (const l of listeners) l();
}

// While the choice is System, a change of the device's scheme (the OS, or the browser's own setting) redraws the open
// page. Watched from the first subscriber on (a module does nothing at load), for the page's life.
let watching = false;
function watchDevice(): void {
  if (watching || typeof window.matchMedia !== 'function') return;
  watching = true;
  const follow = () => {
    if (pinned || prefs.choice !== 'system') return;
    const theme = deviceTheme();
    if (theme === prefs.theme) return;
    prefs = { ...prefs, theme };
    draw();
  };
  window.matchMedia(DARK).addEventListener('change', follow);
  // Include any scheme change between module load and the first subscription.
  follow();
}

function subscribe(l: () => void): () => void {
  ensure();
  watchDevice();
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Draws the chosen theme now (fixtures mode, where fouc.js has not run). */
export function applyTheme(): void {
  ensure();
  watchDevice();
  draw();
}
/** Draws the saved look now, whatever fouc.js drew before the first paint: a cached fouc.js older than this bundle
 *  leaves out a look its own list did not have yet, and the Style rows would show that look checked over the default. */
export function applyLook(): void {
  ensure();
  drawLook();
}
/** The page's first draw of the preferences, before anything renders (app/main.tsx). Fixtures mode takes the theme from
 *  the URL (?theme=light|dark) so shots are deterministic: pinned, the device's scheme not followed; without it (fixtures,
 *  where fouc.js does not run) the Hub's own choice applies, system by default. A built Hub: fouc.js drew the theme and
 *  the look before the first paint, and the saved look is drawn again (applyLook) for a cached older fouc.js.
 *  Fixtures mode takes the look from the URL too (?look=<name>), drawn and not saved. */
export function startPrefs({ fixtures, theme, look = null }: { fixtures: boolean; theme: string | null; look?: string | null }): void {
  if (fixtures && look !== null) prefs = { ...ensure(), look: lookOf(look) };
  if (fixtures && (theme === 'light' || theme === 'dark')) pinTheme(theme);
  else if (fixtures) applyTheme();
  else applyLook();
}
/** Draws `theme` and keeps it (a fixture's ?theme=, so shots are deterministic): the device's scheme is not followed
 *  and nothing is saved, until the person picks a theme. */
export function pinTheme(theme: Theme): void {
  pinned = true;
  prefs = { ...ensure(), theme };
  draw();
}

/** Follows the shell preferences for the current tab. */
export function useShellPrefs() {
  const p = useSyncExternalStore(subscribe, ensure, () => prefs);
  return {
    ...p,
    setCollapsed: (collapsed: boolean) => commit({ collapsed }),
    toggleBranch: (owner: string, id: string) => {
      const branches = ensure().branches;
      const ids = branches?.[owner] ?? [];
      const next: Record<string, string[]> = Object.assign(Object.create(null), branches);
      next[owner] = ids.includes(id) ? ids.filter((v) => v !== id) : [...ids, id];
      commit({ branches: next });
    },
    setTheme: (choice: ThemeChoice) => commit({ choice }),
    /** Picks a look (an offered one; anything else is the default), saves it and draws it at once. */
    setLook: (look: LookName) => commit({ look: lookOf(look) }),
  };
}

/** Matches a media query and follows it: the kit's one hook. */
export { useMedia } from '@kit/media';

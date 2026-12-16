// Choose a browser installation method and the matching instructions.
export interface InstallNavigator {
  install?: () => Promise<unknown>;
  standalone?: boolean;
}

export interface InstallPrompt {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallPath =
  | { kind: 'hidden' | 'steps' }
  | { kind: 'install' | 'prompt'; start: () => Promise<'installed' | 'cancelled' | 'steps'> };

/** No work before the browser call. Both APIs need the activation of the original press. */
export function installPath(nav: InstallNavigator, standalone: boolean, saved?: InstallPrompt): InstallPath {
  if (standalone || nav.standalone === true) return { kind: 'hidden' };
  const install = nav.install;
  if (typeof install === 'function') {
    return {
      kind: 'install',
      async start() {
        try {
          await install.call(nav);
          return 'installed';
        } catch (error) {
          return onRejection(error);
        }
      },
    };
  }
  if (saved) {
    return {
      kind: 'prompt',
      async start() {
        try {
          await saved.prompt();
          const choice = await saved.userChoice;
          return choice.outcome === 'accepted' ? 'installed' : 'cancelled';
        } catch (error) {
          return onRejection(error);
        }
      },
    };
  }
  return { kind: 'steps' };
}

// noDetails: a local browser prompt has no support record. Leave a cancellation quiet and offer
// the browser's own menu for every other refusal, without triggering a second prompt.
function onRejection(error: unknown) {
  return error && typeof error === 'object' && 'name' in error && error.name === 'AbortError' ? 'cancelled' : 'steps';
}

export type Guide = 'ios' | 'mac' | 'android' | 'firefoxAndroid' | 'firefox' | 'chrome' | 'edge' | 'other';

/** Browser names affect only the written instructions. */
export function guideFor({ ios, android, browser }: {
  ios: boolean;
  android: boolean;
  browser: string;
}): Guide {
  if (ios) return 'ios';
  if (android) return browser === 'firefox' ? 'firefoxAndroid' : 'android';
  if (browser === 'safari') return 'mac';
  if (browser === 'firefox') return 'firefox';
  if (browser === 'chrome') return 'chrome';
  if (browser === 'edge') return 'edge';
  return 'other';
}

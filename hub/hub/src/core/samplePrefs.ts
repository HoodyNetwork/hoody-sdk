// The sample Hub (fixture data) on a plain http address. The browser gives such an address no WebCrypto and no Web Locks,
// so the encrypted store (cryptStore.ts) stays shut and every preference would live for one page only. There is nothing of a
// person in the sample data, so its preferences are kept as plain text under a key of their own.
//
// Never on a live Hub: it needs the fixture build, the fixture transport and an insecure address, all three. A live Hub that
// cannot encrypt keeps nothing and says so.
import { hostEnv, localStore } from './host-env';
import { fixtureModeActive } from './transport';

const HEAD = 'hub_sample_pref\n';

export const sampleKeeps = (): boolean =>
  __HUB_FIXTURES__ && fixtureModeActive() && hostEnv().browserPage === true && globalThis.isSecureContext === false;

/** The kept value of a preference slot; undefined: none. */
export function readSamplePref(slot: string): { value: unknown } | undefined {
  try {
    const text = localStore().getItem(HEAD + slot);
    return text === null ? undefined : { value: JSON.parse(text) as unknown };
  } catch { return undefined; }
}

/** false: the browser refused. */
export function writeSamplePref(slot: string, value: unknown): boolean {
  try { localStore().setItem(HEAD + slot, JSON.stringify(value)); return true; } catch { return false; }
}

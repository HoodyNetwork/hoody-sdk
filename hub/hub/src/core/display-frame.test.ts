// The frame a display viewer is drawn in (a computer's desktop, a VM's screen): one set of constants in core, read by
// every page that embeds one.
import { describe, expect, it } from 'vitest';
import * as core from './index';
import { DISPLAY_FRAME_FEATURES, DISPLAY_FRAME_SANDBOX, DISPLAY_FRAME_SLOW_MS, displayFrameAllow } from './display-frame';

const DESK = 'https://p1-c1-display-7001.sv1.computers.example/';
const OWN = { clipboardRead: true } as const;
const NOT_OWN = { clipboardRead: false } as const;
const grants = (origin: string, features: readonly string[] = DISPLAY_FRAME_FEATURES) => features.map((f) => `${f} ${origin}`).join('; ');

describe('display frame constants', () => {
  it('the sandbox lets the viewer run and never lets it move or prompt the Hub', () => {
    expect(DISPLAY_FRAME_SANDBOX).toBe('allow-same-origin allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-pointer-lock');
    for (const w of ['allow-top-navigation', 'allow-modals', 'allow-downloads']) expect(DISPLAY_FRAME_SANDBOX).not.toContain(w);
  });
  it('the features are clipboard, fullscreen and keyboard-map, nothing else', () => {
    expect(DISPLAY_FRAME_FEATURES).toEqual(['clipboard-read', 'clipboard-write', 'fullscreen', 'keyboard-map']);
  });
  it('the slow line is 20 s', () => {
    expect(DISPLAY_FRAME_SLOW_MS).toBe(20_000);
  });
  it('the barrel exports the very values', () => {
    expect(core.DISPLAY_FRAME_SANDBOX).toBe(DISPLAY_FRAME_SANDBOX);
    expect(core.DISPLAY_FRAME_FEATURES).toBe(DISPLAY_FRAME_FEATURES);
    expect(core.DISPLAY_FRAME_SLOW_MS).toBe(DISPLAY_FRAME_SLOW_MS);
    expect(core.displayFrameAllow).toBe(displayFrameAllow);
  });
});

describe('displayFrameAllow', () => {
  it('grants each feature to exactly the given https origins, each once', () => {
    expect(displayFrameAllow([DESK, DESK], OWN)).toBe(grants(new URL(DESK).origin));
  });
  it('clipboard-read only for the account\'s own computer: a shared or unknown one gets the rest, never clipboard-read', () => {
    const origin = new URL(DESK).origin;
    expect(displayFrameAllow([DESK], OWN)).toContain(`clipboard-read ${origin}`);
    const shared = displayFrameAllow([DESK], NOT_OWN);
    expect(shared).toBe(grants(origin, ['clipboard-write', 'fullscreen', 'keyboard-map']));
    expect(shared).not.toContain('clipboard-read');
    // Anything but an explicit true (a caller passing a looser value) grants no clipboard-read.
    expect(displayFrameAllow([DESK], { clipboardRead: 'yes' as unknown as boolean })).not.toContain('clipboard-read');
  });
  it('keeps no plain-http, script, user-info, IP, wildcard or unparsable address', () => {
    for (const g of [OWN, NOT_OWN]) {
      expect(displayFrameAllow(['', 'http://plain.example', 'javascript:alert(1)', 'not a url', 'https://user@host.example/', 'https://@host.example/', 'https://127.0.0.1/', 'https://127.1/', 'https://[::1]/', 'https://*.example.com/'], g)).toBe('');
    }
    expect(displayFrameAllow(['https://*.example.com/', DESK, 'https://127.1/'], OWN)).toBe(grants(new URL(DESK).origin));
  });
});

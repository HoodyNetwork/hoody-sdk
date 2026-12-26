// screen.ts: the one place that asks the browser for the person's screen.
//
//   - takePicture() asks, takes one picture and ends the sharing, in one function: no sharing ever leaves it, whatever happens on the
//     way. It must run inside the press: the browser shows its own window (which tab, window or screen) and only its answer starts a
//     sharing. Nothing is remembered: every call asks again.
//   - A refusal is sorted once, here (refusedOf): the person said no ('closed': nothing is said about it), the system does not let the
//     browser see the screen ('system': one sentence says where to switch it on), or it failed ('failed').
//   - What the browser can do is asked before anything is offered (abilityOf): 'screen', 'camera' (a phone: no screen, but a photo)
//     or 'paste' (neither: the way to paste a screenshot is told).
import { hostEnv } from '@core';
import type { Paint } from './fit';
import type { Pixels } from './pixels';

/** `whole`: the whole screen was shared, not one window or tab. */
export interface Shot { readonly px: Pixels; readonly whole: boolean }
export interface ScreenPort {
  takePicture(signal: AbortSignal): Promise<Shot>;
  readonly paint: Paint;
}

export type Refused = 'closed' | 'system' | 'failed';
/** A refusal as an error, and what an error says of it (anything unknown is 'failed'). */
export const screenError = (screen: Refused, cause?: unknown): Error => Object.assign(new Error(screen, { cause }), { screen });
export const whyOf = (e: unknown): Refused => (e as { screen?: Refused } | null)?.screen ?? 'failed';

// ---- what this browser can do ----

export type Ability = 'screen' | 'camera' | 'paste';
export type System = 'mac' | 'windows' | 'linux' | 'other';
/** What the browser says of itself, as far as it is read here. */
export interface BrowserFacts {
  /** The browser has the function, on a secure page whose own rules do not forbid it. */
  readonly share: boolean;
  /** The main pointer is a finger and nothing hovers, or an iPad that calls itself a Mac. */
  readonly touch: boolean;
  readonly platform: string;
}

/** A phone first: some of its browsers have the function and refuse every call of it, which would be a button that does nothing. */
export const abilityOf = (f: BrowserFacts): Ability => (f.touch ? 'camera' : f.share ? 'screen' : 'paste');
/** The system, for the words of its own keys. */
export function systemOf(platform: string): System {
  return /mac/iu.test(platform) ? 'mac' : /win/iu.test(platform) ? 'windows' : /linux|x11/iu.test(platform) ? 'linux' : 'other';
}
export function browserFacts(): BrowserFacts {
  if (hostEnv().browserPage !== true || typeof navigator === 'undefined') return { share: false, touch: false, platform: '' };
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const rules = (document as Document & { featurePolicy?: { allowsFeature?: (name: string) => boolean } }).featurePolicy;
  const platform = nav.userAgentData?.platform || nav.platform || '';
  return {
    share: globalThis.isSecureContext === true && typeof nav.mediaDevices?.getDisplayMedia === 'function' && rules?.allowsFeature?.('display-capture') !== false,
    touch: (typeof matchMedia === 'function' && matchMedia('(pointer: coarse) and (hover: none)').matches) || (/mac/iu.test(platform) && nav.maxTouchPoints > 1),
    platform,
  };
}

/** Why no sharing started. The browsers have one name for the person's no and the system's no; Chrome says "by system" in its
 *  message, and a source that cannot be read at all is the system's doing on a Mac. */
export function refusedOf(e: unknown, system: System): Refused {
  const name = (e as { name?: unknown } | null)?.name, message = String((e as { message?: unknown } | null)?.message ?? '');
  if (name === 'NotAllowedError') return /by system|system permission/iu.test(message) ? 'system' : /policy/iu.test(message) ? 'failed' : 'closed';
  // A picker closed in some browsers.
  if (name === 'AbortError') return 'closed';
  return name === 'NotReadableError' && system === 'mac' ? 'system' : 'failed';
}

// ---- the browser itself ----

function canvasOf(width: number, height: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) throw screenError('failed');
  return { c, g };
}
function drawn(from: CanvasImageSource, width: number, height: number): Pixels {
  const { g } = canvasOf(width, height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(from, 0, 0, width, height);
  return { width, height, data: g.getImageData(0, 0, width, height).data };
}
/** The pixels on a canvas of their own, for drawing or for a file. */
export function canvasWith(p: Pixels): HTMLCanvasElement {
  const { c, g } = canvasOf(p.width, p.height);
  g.putImageData(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.width, p.height), 0, 0);
  return c;
}
const browserPaint: Paint = {
  encode: (p, quality) => new Promise((ok, no) => canvasWith(p).toBlob((b) => (b ? ok(b) : no(screenError('failed'))), quality === undefined ? 'image/png' : 'image/jpeg', quality)),
  scale: (p, width, height) => drawn(canvasWith(p), width, height),
};

/** The first picture is waited for at most this long. */
const FIRST_MS = 6000;
/** The browser's own window fades out over the screen it asked about: the picture is taken after it. */
const SETTLE_MS = 350;
const wait = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

/** What the browser's window is asked to offer. A window comes first: a whole screen shows this page too. This tab is left out. */
export function pickOptions(): DisplayMediaStreamOptions {
  const o = { video: { displaySurface: 'window' }, audio: false, selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude', monitorTypeSurfaces: 'include' };
  const Controller = (globalThis as { CaptureController?: new () => { setFocusBehavior?: (b: 'no-focus-change') => void } }).CaptureController;
  if (!Controller) return o;
  // The person stays here, where the picture is shown next; without this Chrome goes to the tab or window that was chosen.
  const controller = new Controller();
  controller.setFocusBehavior?.('no-focus-change');
  return { ...o, controller } as DisplayMediaStreamOptions;
}

/** One picture of a running sharing, drawn by a video element that is never in the page. */
async function look(stream: MediaStream, signal: AbortSignal): Promise<Pixels> {
  const track = stream.getVideoTracks()[0];
  // Ended by the browser (its own Stop sharing, a closed window) or by the person here: no picture, at once.
  const still = () => { if (signal.aborted || !track || track.readyState === 'ended') throw screenError('failed'); };
  still();
  const v = document.createElement('video');
  try {
    v.muted = true;
    v.playsInline = true;
    v.srcObject = stream;
    void v.play()?.catch(() => undefined);
    const until = Date.now() + FIRST_MS;
    while (v.videoWidth === 0 || v.readyState < 2) {
      still();
      if (Date.now() > until) throw screenError('failed');
      await wait(40);
    }
    await wait(SETTLE_MS);
    still();
    return drawn(v, v.videoWidth, v.videoHeight);
  } finally { v.srcObject = null; }
}

export const browserScreen: ScreenPort = {
  paint: browserPaint,
  async takePicture(signal) {
    const { platform } = browserFacts();
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getDisplayMedia(pickOptions()); } catch (e) { throw screenError(refusedOf(e, systemOf(platform)), e); }
    const stop = () => { for (const x of stream.getTracks()) x.stop(); };
    signal.addEventListener('abort', stop);
    try {
      const whole = (stream.getVideoTracks()[0]?.getSettings() as { displaySurface?: string } | undefined)?.displaySurface === 'monitor';
      return { px: await look(stream, signal), whole };
    } finally {
      signal.removeEventListener('abort', stop);
      stop();
    }
  },
};

// noticeImage.ts: where a notice's picture is read from. The address is built here from the picture's id alone, never
// taken from the wire: a picture is served by the Hoody API that served this Hub, at /api/v1/notification-images/<id>
// (the sha256 of its bytes), so the page's own `img-src 'self'` covers it.
//
// Contract:
//   - noticeImageSrc(id): the picture's address, or null where the Hub draws its words instead ("Picture: <alt>"):
//     an id that is not 64 lower-case hex characters; the one-file Hub (its pictures are data: and blob: only, and its
//     Hoody is another origin). Served: `/api/v1/notification-images/<id>`. The terminal never asks: it draws a
//     picture as its words (noticeBits.term.tsx, kit Picture.term.tsx).
//   - In fixture mode (dev, shots, tests) a drawing stands in, chosen by the id's first two characters: `dd` the dark
//     campaign drawing, `ee` a picture that never loads (the page shows its words), anything else the light campaign
//     drawing. Every drawing is 1500x500, the size the fixtures give. A production build has none of it.
import { fixtureModeActive } from './transport';
import { apiOrigin, isStandalone } from './origin';
import { API_BASE } from './session';

const ID_RE = /^[0-9a-f]{64}$/;

/** A fixture campaign drawing in its own stylesheet's colours (never shipped: it folds away with __HUB_FIXTURES__). */
const drawing = (sheet: string): string =>
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="500" viewBox="0 0 1500 500">` +
      `<style>${sheet} text{font-family:Helvetica,Arial,sans-serif}</style>` +
      `<defs><pattern id="d" width="40" height="40" patternUnits="userSpaceOnUse"><circle class="dot" cx="4" cy="4" r="3"/></pattern></defs>` +
      `<rect class="bg" width="1500" height="500"/>` +
      `<rect x="1020" width="480" height="500" fill="url(#d)"/>` +
      `<rect class="bar" x="96" y="96" width="120" height="16"/>` +
      `<text class="ink" x="96" y="250" font-size="108" font-weight="700">Hoody is on X</text>` +
      `<text class="soft" x="100" y="336" font-size="44">@Hoody_AI: new releases, server stock and deals</text>` +
      `</svg>`,
  );
const FIXTURE_LIGHT = __HUB_FIXTURES__ ? drawing('.bg{fill:#f5f3ee} .ink{fill:#141414} .soft{fill:#4a4a4a} .dot{fill:#d9d5cb} .bar{fill:#ffd400}') : '';
const FIXTURE_DARK = __HUB_FIXTURES__ ? drawing('.bg{fill:#141518} .ink{fill:#f4f4f4} .soft{fill:#b8b8b8} .dot{fill:#2c2e33} .bar{fill:#ffd400}') : '';
/** Not a picture: the browser fails to draw it, as it would a picture the API no longer serves. */
const FIXTURE_BROKEN = __HUB_FIXTURES__ ? 'data:image/png;base64,AAAA' : '';

/** The address of notice picture `id`, or null where the Hub shows its words instead (see the contract). */
export function noticeImageSrc(id: string): string | null {
  if (typeof id !== 'string' || !ID_RE.test(id)) return null;
  if (__HUB_FIXTURES__ && fixtureModeActive()) return id.startsWith('dd') ? FIXTURE_DARK : id.startsWith('ee') ? FIXTURE_BROKEN : FIXTURE_LIGHT;
  // The one-file Hub: its Hoody is another origin, and its own policy allows data: and blob: pictures only.
  if (isStandalone() || apiOrigin() !== '') return null;
  return `${API_BASE}/notification-images/${id}`;
}

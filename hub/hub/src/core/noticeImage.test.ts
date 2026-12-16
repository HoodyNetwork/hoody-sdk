// noticeImage.test.ts: a notice picture's address is built from its id alone: the API that served this Hub, never an
// address from the wire; none on the one-file Hub (its pictures are data: and blob: only) or for an id that is not one.
import { afterEach, describe, expect, it, vi } from 'vitest';

const mode = vi.hoisted(() => ({ standalone: false, origin: '' as string | null, fixtures: false }));
vi.mock('./origin', async (orig) => ({ ...(await orig<Record<string, unknown>>()), isStandalone: () => mode.standalone, apiOrigin: () => mode.origin }));
vi.mock('./transport', async (orig) => ({ ...(await orig<Record<string, unknown>>()), fixtureModeActive: () => mode.fixtures }));

import { noticeImageSrc } from './noticeImage';

const A = 'a'.repeat(64);
afterEach(() => {
  mode.standalone = false;
  mode.origin = '';
  mode.fixtures = false;
});

describe('noticeImageSrc', () => {
  it('served: the picture route of this page\'s own API', () => {
    expect(noticeImageSrc(A)).toBe(`/api/v1/notification-images/${A}`);
  });
  it('an id that is not 64 lower-case hex characters has no address', () => {
    for (const id of ['', 'A'.repeat(64), 'a'.repeat(63), 'a'.repeat(65), `${'a'.repeat(62)}/x`, '../../users/me', 7 as unknown as string]) expect(noticeImageSrc(id), String(id)).toBeNull();
  });
  it('the one-file Hub draws the words instead', () => {
    mode.standalone = true;
    mode.origin = 'https://api.hoody.com';
    expect(noticeImageSrc(A)).toBeNull();
    mode.standalone = false;
    expect(noticeImageSrc(A)).toBeNull();
  });
  it('fixture mode: a drawing of its own, never a request', () => {
    mode.fixtures = true;
    expect(noticeImageSrc(A)).toMatch(/^data:image\/svg\+xml;/);
    expect(noticeImageSrc('d'.repeat(64))).toMatch(/^data:image\/svg\+xml;/);
    expect(noticeImageSrc('d'.repeat(64))).not.toBe(noticeImageSrc(A));
    expect(noticeImageSrc('e'.repeat(64))).toMatch(/^data:image\/png;/);
  });
});

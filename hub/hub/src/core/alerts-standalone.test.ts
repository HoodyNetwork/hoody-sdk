// alerts.ts alertIcon: a browser alert never names a file the page's own origin does not have. The served Hub's alerts
// carry its /auth/ icon; the standalone Hub (one HTML file on any origin, or a file) has no /auth/ folder of its own and
// loads no picture from outside itself: it uses the PNG icon the file carries, a data: URL (the assembled file's link:
// standalone/bundle.single.test.ts).
import { describe, expect, it } from 'vitest';
import { alertIcon } from './alerts';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('alertIcon', () => {
  it('the served Hub: its own icon, as always', () => {
    expect(alertIcon(false, null)).toBe('/auth/favicon-96x96.png');
    expect(alertIcon(false, PNG)).toBe('/auth/favicon-96x96.png');
  });

  it("the standalone Hub: the file's own PNG icon (a data: URL), never an address on any origin", () => {
    expect(alertIcon(true, PNG)).toBe(PNG);
  });

  it('the standalone Hub without that icon, or with anything but a PNG data: URL: no icon at all (the browser shows its own)', () => {
    for (const o of [null, '', 'https://cloud.test/auth/favicon-96x96.png', 'http://127.0.0.1:8080/auth/favicon-96x96.png', '/auth/favicon-96x96.png', 'data:image/svg+xml;base64,PHN2Zy8+', 'data:image/png;base64,AA" onerror="x', `${PNG} `])
      expect(alertIcon(true, o), String(o)).toBeUndefined();
  });
});

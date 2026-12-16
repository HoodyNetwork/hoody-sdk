// The Email section strip leads the content wherever the rail is not drawn, so every section stays one press away:
// narrow (not on a mailbox, domain or webhook screen, nor over an open email), and wider whenever an open email pushed
// the rail aside.
import { describe, expect, it } from 'vitest';
import { sectionStrip } from './parts/common';

describe('section strip', () => {
  it('an open email that pushed the rail aside keeps the strip', () => {
    expect(sectionStrip({ narrow: false, readerFirst: true, subObject: false, emailOpen: true })).toBe(true);
  });
  it('narrow: the strip leads a list screen, not a sub-object or an open email', () => {
    expect(sectionStrip({ narrow: true, readerFirst: false, subObject: false, emailOpen: false })).toBe(true);
    expect(sectionStrip({ narrow: true, readerFirst: false, subObject: true, emailOpen: false })).toBe(false);
    expect(sectionStrip({ narrow: true, readerFirst: false, subObject: false, emailOpen: true })).toBe(false);
  });
  it('wide with the rail drawn: no strip', () => {
    expect(sectionStrip({ narrow: false, readerFirst: false, subObject: false, emailOpen: true })).toBe(false);
  });
});

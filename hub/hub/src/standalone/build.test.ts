// build.ts: the one-file Hub's build number against a Hoody's `hub_file_min`.
import { describe, expect, it } from 'vitest';
import { fileTooOld, fileVersion, HUB_FILE_BUILD, newerFile, VERSION_META } from './build';

describe('fileTooOld', () => {
  it('the build number is a whole number from 1', () => {
    expect(Number.isSafeInteger(HUB_FILE_BUILD) && HUB_FILE_BUILD >= 1).toBe(true);
  });

  it('refuses only a floor above this build', () => {
    expect(fileTooOld(HUB_FILE_BUILD + 1)).toBe(true);
    expect(fileTooOld(HUB_FILE_BUILD)).toBe(false);
    expect(fileTooOld(1)).toBe(false);
    expect(fileTooOld(5, 4)).toBe(true);
    expect(fileTooOld(4, 4)).toBe(false);
  });

  it('a Hoody that names no floor (older API, malformed value) never refuses', () => {
    expect(fileTooOld(null)).toBe(false);
  });
});

describe('fileVersion: this file\'s own version, from the meta its build writes', () => {
  const page = (content: string | null): Document => {
    const doc = document.implementation.createHTMLDocument('t');
    if (content !== null) {
      const m = doc.createElement('meta');
      m.name = VERSION_META;
      m.content = content;
      doc.head.append(m);
    }
    return doc;
  };

  it('an X.Y.Z is read as written', () => {
    expect(fileVersion(page('1.0.3'))).toBe('1.0.3');
  });

  it('no meta, or one that is not X.Y.Z: none', () => {
    expect(fileVersion(page(null))).toBeNull();
    for (const bad of ['', '1.0', '1.0.3-rc.1', 'x']) expect(fileVersion(page(bad))).toBeNull();
    expect(fileVersion(null)).toBeNull();
  });
});

describe('newerFile: an offer only when it is higher, part by part as numbers', () => {
  it('higher: the offer', () => {
    expect(newerFile('1.0.4', '1.0.3')).toBe('1.0.4');
    expect(newerFile('1.1.0', '1.0.9')).toBe('1.1.0');
    expect(newerFile('2.0.0', '1.99.99')).toBe('2.0.0');
    expect(newerFile('1.0.10', '1.0.9')).toBe('1.0.10');
  });

  it('equal, older, missing or malformed: null', () => {
    expect(newerFile('1.0.3', '1.0.3')).toBeNull();
    expect(newerFile('1.0.2', '1.0.3')).toBeNull();
    expect(newerFile('1.0.9', '1.0.10')).toBeNull();
    expect(newerFile('0.9.9', '1.0.0')).toBeNull();
    expect(newerFile(null, '1.0.3')).toBeNull();
    expect(newerFile(undefined, '1.0.3')).toBeNull();
    expect(newerFile('1.0.4', null)).toBeNull();
    for (const bad of ['1.0.4-rc.1', '1.0.4.1', 'v1.0.4', ' 1.0.4', '9']) expect(newerFile(bad, '1.0.3')).toBeNull();
  });
});

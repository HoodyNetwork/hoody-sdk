// Vitest: the words that state the upload limits name them on the base the limits are kept in. The limits are whole
// GiB (LIMITS in upload.ts), and the dialog shows a file's own size in decimal GB: a file of exactly the limit reads
// "11 GB", so a sentence that said "up to 10 GB a file" beside it looked broken. The sentences say GiB.
import { describe, expect, it } from 'vitest';
import { formatBytes } from '@kit';
import { LIMITS } from './upload';
import upload from './Upload.strings.en.json';
import strings from './strings.en.json';

const GiB = 1024 ** 3;
const fileCap = LIMITS.fileBytes / GiB;
const batchCap = LIMITS.batchBytes / GiB;

describe('upload limits in words', () => {
  it('the limits are whole GiB, and a file at the limit reads a bigger number in decimal GB', () => {
    expect(Number.isInteger(fileCap)).toBe(true);
    expect(Number.isInteger(batchCap)).toBe(true);
    // What the dialog shows beside the sentence for a file of exactly the limit.
    expect(formatBytes(LIMITS.fileBytes)).toBe('11\u00a0GB');
  });

  it('a file over the limit is told the limit in GiB', () => {
    expect(upload['bad.tooBig']).toContain(`${fileCap} GiB`);
    expect(upload['bad.tooBig']).not.toMatch(/\d\s?GB\b/);
  });

  it('an upload over the batch limit is told the limit in GiB', () => {
    expect(upload['problem.tooBig']).toContain(`${batchCap} GiB`);
    expect(upload['problem.tooBig']).not.toMatch(/\d\s?GB\b/);
  });

  it('the FAQ answer states both limits in GiB', () => {
    const a = strings['faq.limits.a'];
    expect(a).toContain(`${batchCap} GiB`);
    expect(a).toContain(`${fileCap} GiB a file`);
    expect(a).not.toMatch(/\d\s?GB\b/);
  });
});

// The agent's answers to a review asked for or set up (auto_review_* codes): each reads in plain words from the one map, never the
// code or the agent's message, and a call of unknown outcome still reads "may have gone through".
import { describe, expect, it } from 'vitest';
import { errorInfo, type ErrorInfo } from '@core';
import { ERROR_WORD_KEYS, errorWords } from './errorWords';
import strings from './strings.en.json';

const info = (e: Record<string, unknown>): ErrorInfo => errorInfo(e, { page: 'ai', now: new Date('2026-12-16T12:00:00Z') });
const key = (e: Record<string, unknown>) => errorWords(info(e)).key;

// The statuses the agent's OpenAPI declares for each code.
const CODES = {
  auto_review_busy: [409, 'err.reviewBusy'],
  auto_review_disabled: [409, 'err.reviewDisabled'],
  auto_review_failed: [503, 'err.reviewFailed'],
  auto_review_invalid: [400, 'err.reviewInvalid'],
  auto_review_nothing_to_review: [409, 'err.reviewNothing'],
  auto_review_refused_freehand: [409, 'err.reviewFreehand'],
  auto_review_refused_no_model: [409, 'err.reviewNoModel'],
  auto_review_refused_reviewer: [422, 'err.reviewReviewer'],
  auto_review_refused_tool_ceiling: [409, 'err.reviewToolCeiling'],
} as const;

describe('auto_review_* error words', () => {
  for (const [code, [status, words]] of Object.entries(CODES)) {
    it(`${code} reads as its own sentence`, () => {
      // core keeps the code (a published one), so the words can come from it.
      expect(info({ status, code }).code).toBe(code);
      expect(key({ status, code, message: 'AGENT MESSAGE' })).toBe(words);
      expect(ERROR_WORD_KEYS).toContain(words);
      expect(strings[words]).toBeTruthy();
      expect(strings[words]).not.toMatch(/auto_review|AGENT/);
    });
  }
  it('a busy refusal of unknown outcome still reads "may have gone through"', () => {
    expect(key({ pending: true, status: 409, code: 'auto_review_busy' })).toBe('err.pending');
  });
});

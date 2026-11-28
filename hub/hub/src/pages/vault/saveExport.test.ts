// Vitest: the export file is handed over as JSON: core's save gets application/json, the size bound
// and the file's name, and its refusal reads as not saved.
import { describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';

const seen = vi.hoisted(() => ({ calls: [] as unknown[][], answer: { ok: true, name: 'f', bytes: 2 } as object }));
vi.mock('@core', async (orig) => ({
  ...(await orig<typeof Core>()),
  save: (...a: unknown[]) => {
    seen.calls.push(a);
    return seen.answer;
  },
}));

describe('saveExport', () => {
  it('hands the text over as application/json, and a refusal is not saved', async () => {
    const { saveExport, EXPORT_MAX_BYTES } = await import('./exportVault');
    expect(saveExport('{}', 'vault-personal.json')).toBe(true);
    expect(seen.calls[0]).toEqual(['vault-personal.json', ['{}'], { maxBytes: EXPORT_MAX_BYTES, type: 'application/json' }]);
    seen.answer = { refused: 'NO_FILES' };
    expect(saveExport('{}', 'vault-personal.json')).toBe(false);
  });
});

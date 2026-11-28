// Vitest: the notebooks the picker lists sort in the Hub's language (hubLocale), never the browser's default
// collation. Swedish puts Ä after Z; English beside A.
import { describe, expect, it, vi } from 'vitest';

const locale = vi.hoisted(() => ({ tag: 'sv' }));
vi.mock('@kit/pure', async (orig) => ({ ...(await orig<Record<string, unknown>>()), hubLocale: () => locale.tag }));
const { notebooksOf } = await import('./notesPages');

const ID = (c: string) => c.repeat(24);
const body = { notebooks: [{ id: ID('a'), name: 'Zeta', user: { id: ID('u'), role: 'owner' } }, { id: ID('b'), name: 'Äpple', user: { id: ID('u'), role: 'owner' } }] };

describe('notebooksOf: sorted in the Hub locale', () => {
  it('follows hubLocale()', () => {
    locale.tag = 'sv';
    expect(notebooksOf(body)!.map((b) => b.name)).toEqual(['Zeta', 'Äpple']);
    locale.tag = 'en';
    expect(notebooksOf(body)!.map((b) => b.name)).toEqual(['Äpple', 'Zeta']);
  });
});

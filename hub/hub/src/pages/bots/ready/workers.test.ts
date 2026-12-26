// Which drawing a ready-made Bot has beside its example message: each Bot of the catalogue its own, nobody else one.
import { describe, expect, it } from 'vitest';
import raw from './catalogue.gen.json';
import { workerArt } from './workers';

describe('the ready-made Bots in their working clothes', () => {
  it('every Bot of the catalogue has one, and no two the same', () => {
    const arts = raw.templates.map((b) => ({ id: b.id, art: workerArt(b) }));
    for (const { id, art } of arts) expect(art, id).toBeDefined();
    expect(new Set(arts.map((a) => a.art)).size).toBe(arts.length);
  });
  it('Project Remix has one before it is in the catalogue', () => {
    expect(workerArt({ id: 'hoody/project-remix' })).toBeDefined();
  });
  it('a Bot nobody drew has none, also one with the name of something every object has', () => {
    expect([workerArt({ id: 'hoody/paper-clerk' }), workerArt({ id: 'constructor' })]).toEqual([undefined, undefined]);
  });
});

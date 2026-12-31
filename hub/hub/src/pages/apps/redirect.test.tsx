// Vitest: /apps is a page of its own (the shelf). What its addresses name, and the order of the shelf.
import { describe, expect, it } from 'vitest';
import { starterIds } from './fixtures';
import { findView, type Starter } from './logic';
import { appHref, isWorded, markOf, shelfOf, shownOf } from './shelf/things';

const starters: Starter[] = starterIds.map((id) => ({ id, name: id, description: '', opensIn: 'web', available: true, shares: false }));

describe('the /apps addresses', () => {
  it('name the shelf, an app, an opened app, a GitHub program and the library', () => {
    expect(shownOf('')).toEqual({ view: 'shelf' });
    expect(shownOf('library')).toEqual({ view: 'library' });
    expect(shownOf('gimp')).toEqual({ view: 'thing', id: 'gimp' });
    expect(shownOf('agent:claude')).toEqual({ view: 'thing', id: 'agent:claude' });
    expect(shownOf('run:a1b2c3')).toEqual({ view: 'run', id: 'a1b2c3' });
    expect(shownOf('github:owner/repo')).toEqual({ view: 'github', id: 'owner/repo' });
    expect(appHref.github('owner/repo')).toBe('/apps?app=github%3Aowner%2Frepo');
  });
});

describe('the shelf', () => {
  it('holds every app of the catalogue and the four agents, each with words and a mark', () => {
    const all = shelfOf(findView('', starters, {}).list);
    expect(all.map((x) => x.key)).toEqual(['firefox', 'vscodium', 'agent:claude', 'jupyterlab', 'agent:codex', 'agent:gemini', 'agent:opencode', 'mousepad', 'pcmanfm', 'miniserve', 'gimp', 'htop', 'btop', 'ncdu']);
    for (const x of all) {
      expect(markOf(x.agent ? x.agent.id : x.key), x.key).not.toBeNull();
      if (x.item) expect(isWorded(x.item.id), x.key).toBe(true);
    }
  });
  it('keeps an app it does not know, at the end', () => {
    const more: Starter = { id: 'newapp', name: 'New app', description: 'x', opensIn: 'web', available: true, shares: false };
    expect(shelfOf(findView('', [more, ...starters], {}).list).at(-1)?.key).toBe('newapp');
  });
});

// Vitest: the tile URL vectors name a fixture server, never a real-looking machine label. The vectors ship with the Hub
// source, so every server label in them (the inputs' targets and the host of every expected URL) is one of
// fixtureWorld's servers, apart from the two hostile values the refusal vectors plant on purpose.
import { describe, expect, it } from 'vitest';
import { fixtureWorld } from '@core';
import { VECTOR_DOMAIN, VECTOR_TARGET } from './vectors';
import storedVectors from './vectors.json';

interface StoredVector { readonly target?: { readonly server_name: string }; readonly expect?: { readonly url?: string } }

const WORLD_SERVERS = new Set(fixtureWorld.servers.map((s) => s.name));
// The refusal vectors' planted server names: they test that a bad label is refused, so they are not a server.
const HOSTILE = new Set(['evil.test/', 'u@evil']);

/** The server label of a URL on the vectors' domain (the label between the computer label and the domain), or null. */
function serverLabelOf(url: string): string | null {
  const host = new URL(url).hostname.toLowerCase();
  if (!host.endsWith('.' + VECTOR_DOMAIN)) return null;
  const labels = host.slice(0, -(VECTOR_DOMAIN.length + 1)).split('.');
  return labels.length >= 2 ? (labels[labels.length - 1] as string) : null;
}

/** Every server label the vectors name that is not a fixtureWorld server or a planted hostile value. */
function strayLabels(vectors: readonly StoredVector[], target: { server_name: string }): string[] {
  const seen = new Set<string>([target.server_name]);
  for (const v of vectors) {
    if (v.target) seen.add(v.target.server_name);
    const label = v.expect?.url ? serverLabelOf(v.expect.url) : null;
    if (label !== null) seen.add(label);
  }
  return [...seen].filter((l) => !WORLD_SERVERS.has(l) && !HOSTILE.has(l)).sort();
}

describe('tile URL vectors name a fixtureWorld server', () => {
  it('VECTOR_TARGET, every vector target and every expected URL use a fixtureWorld server label', () => {
    const vectors = (storedVectors as { vectors: readonly StoredVector[] }).vectors;
    expect(vectors.filter((v) => v.expect?.url && serverLabelOf(v.expect.url) !== null).length).toBeGreaterThan(100);
    expect(strayLabels(vectors, VECTOR_TARGET)).toEqual([]);
  });

  it('a machine-style label is caught (planted control)', () => {
    const planted = [{ target: { server_name: 'n12' }, expect: { url: `https://p1a2b3-c0ffee-terminal-1.xx-yyy-1.${VECTOR_DOMAIN}/` } }];
    expect(strayLabels(planted, { server_name: 'n12' })).toEqual(['xx-yyy-1']);
    expect(strayLabels([], { server_name: 'zz-qqq-9' })).toEqual(['zz-qqq-9']);
  });
});

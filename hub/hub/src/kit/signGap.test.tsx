// The space before a computer's sign in a sentence is as wide as the one after it (signGap.ts): where the language has one there, in
// every language, and the sentence still reads, copies and is found as it was written.
import { render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sentence, signStarts, startsAs } from './signGap';

function Signed({ name }: { name: string; sign?: boolean }) { return <b>{name}</b>; }
signStarts.add(Signed);
function Several() { return <Signed name="atlas" />; }
startsAs.set(Several, Signed);
function Plain() { return <b>atlas</b>; }

const files = import.meta.glob<Record<string, string>>('../pages/apps/shelf/strings.*.json', { eager: true, import: 'default' });
const shown = (words: string, part = <Signed name="atlas" />) => {
  const [before = '', after = ''] = words.split('{{computer}}');
  const { container } = render(<p>{sentence(before, part, after)}</p>);
  return { text: container.textContent, gaps: container.querySelectorAll('[data-sign-gap]').length };
};

describe('the space before a computer sign', () => {
  it('is made in all twelve languages where the sentence has a space there, and nowhere else', () => {
    const all = Object.entries(files).map(([file, table]) => ({ file, words: table['board.apps'] ?? '' }));
    expect(all).toHaveLength(12);
    for (const { file, words } of all) expect(shown(words), file).toEqual({ text: words.replace('{{computer}}', 'atlas'), gaps: words.includes(' {{computer}}') ? 1 : 0 });
    expect(all.filter(({ words }) => words.startsWith('{{computer}}')).length, 'some start with the sign').toBeGreaterThan(2);
  });

  it('is made before a part that begins with such a name, not before one that shows no sign', () => {
    expect(shown('Apps on {{computer}}', <Several />).gaps).toBe(1);
    expect(shown('Apps on {{computer}}', <Signed name="atlas" sign={false} />).gaps).toBe(0);
    expect(shown('Apps on {{computer}}', <Plain />).gaps).toBe(0);
  });

  it('is 5px, as the room between the sign and the name', () => {
    const css = readFileSync(join(import.meta.dirname, 'controls/ComputerLink.module.css'), 'utf8');
    expect(css).toMatch(/\[data-sign-gap\]\) \{\s*font-size: 0;\s*word-spacing: 5px;/);
    expect(css).toMatch(/\.signed \{[^}]*padding-inline-start: 21px;/); // 16 px of sign, 5 px of room
  });
});

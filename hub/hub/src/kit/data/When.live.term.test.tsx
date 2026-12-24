// When live="past" in the terminal (When.term.tsx over When.live.ts): the web's words, kept current by the same clock.
//   - the words (in the label's phrase) are drawn and named; the exact moment is the node's description
//   - clock skew up to five minutes ahead draws "now"; further ahead draws the dated phrase (never "in 10 minutes",
//     never nothing); not a date draws nothing
//   - another moment in the same place reads its own age at once, never the last moment's clock sample
//   - inside a text run: the phrase alone, on the run's line
import { afterEach, expect, setSystemTime, test } from 'bun:test';
import { useState, type ReactNode } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, Text } from '../../term/prim';
import { queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { formatDateTime } from '../format';
import { When } from './When';

let t: TestTerm | null = null;
afterEach(() => {
  t?.renderer.destroy();
  t = null;
  setSystemTime();
});

const M = 60_000;
const H = 60 * M;
const draw = async (node: ReactNode): Promise<string> => {
  t?.renderer.destroy();
  t = await drawTest(<FocusRoot>{node}</FocusRoot>, { width: 60, height: 3 });
  return t.settle();
};
const textNodes = () => queryAllByRole(semanticsOf(t!.renderer as never), 'text');
const created = (when: string) => `Created ${when}`;
const createdOn = (date: string) => `Created on ${date}`;

test('the phrase is drawn and named; the exact moment is its description', async () => {
  const at = new Date(Date.now() - 5 * M);
  const f = await draw(<When at={at} live="past" label={created} dateLabel={createdOn} />);
  expect(f).toContain('Created 5 minutes ago');
  const node = textNodes().find((n) => n.name === 'Created 5 minutes ago');
  expect(node?.description).toBe(formatDateTime(at));
});

test('clock skew: three minutes ahead draws "now", never "in 3 minutes"', async () => {
  const at = new Date(Date.now() + 3 * M);
  const f = await draw(<When at={at} live="past" label={created} dateLabel={createdOn} />);
  expect(f).toContain('Created now');
  expect(f).not.toContain('in 3');
});

test('ten minutes ahead: the dated phrase, drawn and named, never "in 10 minutes" and never nothing', async () => {
  const at = new Date(Date.now() + 10 * M);
  const f = await draw(<When at={at} live="past" label={created} dateLabel={createdOn} />);
  expect(f).toContain(`Created on ${formatDateTime(at)}`);
  expect(f).not.toContain('in 10');
  expect(textNodes().some((n) => n.name === `Created on ${formatDateTime(at)}`)).toBe(true);
});

test('not a date: nothing is drawn', async () => {
  const f = await draw(<Text>[<When at="soon" live="past" label={created} dateLabel={createdOn} />]</Text>);
  expect(f).toContain('[]');
  expect(f).not.toContain('Created');
});

test('another moment in the same place reads its own age at once, never the last moment\'s clock sample', async () => {
  // Two hour-cadence moments (no tick between them): the second, shown 50 minutes after the first was drawn, is
  // 36 h 1 min old now ("2 days ago"); read at the first one's sample it would be 35 h 11 min ("yesterday").
  const start = Date.now();
  let open: ((at: number) => void) | null = null;
  function Place() {
    const [at, setAt] = useState(start - 36 * H + M);
    open = setAt;
    return <When at={at} live="past" />;
  }
  const f = await draw(<Place />);
  expect(f).toContain('yesterday');
  setSystemTime(new Date(start + 50 * M));
  open!(start + 50 * M - 36 * H - M);
  const g = await t!.settle();
  expect(g).toContain('2 days ago');
});

test('inside a text run: the phrase alone, on the run\'s line', async () => {
  const at = new Date(Date.now() - 2 * H);
  const f = await draw(<Text>atlas · <When at={at} live="past" label={created} /></Text>);
  expect(f).toContain('atlas · Created 2 hours ago');
});

// RowNote with something to press in it. A box inside a run of text ends the page in a terminal, so a note draws its words
// as text and each part beside them, whatever the part is: a kit control, a tip, or a page's own component that this
// note knows nothing about. A note of words alone, with the kit's inline parts among them, stays one run that wraps by word.
//
// | What stands in the note | Test |
// |---|---|
// | each kind of part, between words / alone / in a plain tag / in a note inside the note | '<kind>: …' |
// | the part still works: a button is reached by Tab and pressed by Enter | 'a button beside words is pressed' |
// | the words beside a part keep their spaces and their muted colour | '<kind>: drawn between words, in their order' |
// | a meter that fills its row | 'a meter that fills its row: …' |
// | a tip on a tag stays a tip | 'tag with a tip: …' |
// | words with inline parts | 'words with …: one run, as a Text of the same' |
// | a note inside a run of text | 'inside a run of text only the words are drawn', '… an id in a part's words stays hidden' |
import { afterEach, expect, test } from 'bun:test';
import '../../term/env/router-globals';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/history';
import { createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { parseSearch, stringifySearch } from '../../term/app/router';
import { Box, FocusRoot, Text, colour } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Button, IconButton, LinkButton } from '../controls/Button';
import { CountryFlag } from '../controls/CountryFlag';
import { Kbd } from '../controls/Kbd';
import { ExtLink, Link, TextButton } from '../controls/Link';
import { Icon } from '../icons';
import { FaqLink } from '../layouts/Faq';
import { InfoTip } from '../overlays/InfoTip';
import { Meter } from '../widgets/Widgets';
import { CodeLine, CopyButton, IdChip } from './Ids';
import { RowNote, StatusPill, Tag } from './Display';
import { When } from './When';

const none = (): void => undefined;
const ID = 'abcdef0123456789abcdef01';
/** A page's own component: words and a button, which nothing outside it can tell. */
const Restart = ({ onPress = none }: { onPress?: () => void }) => <>Too old. <TextButton onPress={onPress}>Restart</TextButton></>;
/** A page's own component that is one sentence. */
const Sentence = () => <>sent once more</>;

/** kind → the part, and what of it stands on the screen. */
const PARTS: Readonly<Record<string, readonly [() => ReactNode, string]>> = {
  'tip on a word': [() => <InfoTip text="Why it is so" subject="word">word</InfoTip>, 'word'],
  'info mark': [() => <InfoTip text="Why it is so" subject="word" />, 'ⓘ'],
  'text button': [() => <TextButton onPress={none}>Change</TextButton>, 'Change'],
  button: [() => <Button onPress={none}>Change</Button>, 'Change'],
  'icon button': [() => <IconButton icon="x" label="Close" onPress={none} />, ''],
  'link button': [() => <LinkButton href="/logs">Logs</LinkButton>, 'Logs'],
  link: [() => <Link href="/logs">Logs</Link>, 'Logs'],
  'question link': [() => <FaqLink item={{ id: 'q', q: 'How?', a: 'So.' } as never}>How it works</FaqLink>, 'How it works'],
  'id chip': [() => <IdChip id={ID} />, 'abcd…ef01'],
  'copy button': [() => <CopyButton text="x" label="Key" />, ''],
  'code line': [() => <CodeLine value="hoody login" />, 'hoody login'],
  'state with a tip': [() => <StatusPill tone="ok" tip="Why it is so">Running</StatusPill>, 'Running'],
  'tag with a tip': [() => <Tag tip="Why it is so">Beta</Tag>, 'Beta'],
  'tag that can be removed': [() => <Tag onRemove={none}>Beta</Tag>, 'Beta'],
  'hidden link': [() => <ExtLink url="https://example.com/invite" secret />, 'https://••••'],
  'hidden link with words': [() => <ExtLink url="https://example.com/invite" secret>the invite</ExtLink>, 'the invite'],
  'link to an address with an id': [() => <ExtLink url={`https://example.com/${ID}`} />, 'https://••••'],
  'box of the page': [() => <Box dir="row"><Text>boxed</Text></Box>, 'boxed'],
  'component with a button': [() => <Restart />, 'Restart'],
  'component of words': [() => <Sentence />, 'sent once more'],
};

let t: TestTerm | null = null;
afterEach(async () => { await t?.dispose(); t = null; });
async function draw(node: ReactNode, width = 78): Promise<string> {
  const root = createRootRoute({ component: () => <>{node}</> });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://hub.term', parseSearch, stringifySearch } as never);
  t = await drawTest(
    <QueryClientProvider client={new QueryClient()}>
      <FocusRoot><OverlayHost><Box dir="column" width={width}><RouterProvider router={router as never} /></Box></OverlayHost></FocusRoot>
    </QueryClientProvider>,
    { width: 80, height: 16 },
  );
  return t.settle();
}
const flat = (f: string): string => f.replace(/\s+/g, ' ').trim();
const focused = (): string | undefined => focusedNode(semanticsOf(t!.renderer as never))?.name;
/** The colour a word is drawn in. */
const inkOf = (word: string): number[] | undefined =>
  t!.captureSpans().lines.flatMap((l) => l.spans).find((s) => s.text.includes(word))?.fg.toInts().slice(0, 3);
const MUTED = [1, 3, 5].map((i) => parseInt((colour('muted') as string).slice(i, i + 2), 16));

for (const [kind, [part, shown]] of Object.entries(PARTS)) {
  test(`${kind}: drawn between words, in their order`, async () => {
    const f = flat(await draw(<RowNote>before {part()} after</RowNote>));
    // The spaces beside the part stay: "before Change after", never "beforeChange".
    expect(f).toStartWith('before ');
    expect(f).toEndWith(' after');
    expect(f.slice('before'.length, -'after'.length)).toContain(shown);
    // Something of the part stands there, also when its look is a mark alone.
    expect(f.slice('before'.length, -'after'.length).trim()).not.toBe('');
    expect(inkOf('before')).toEqual(MUTED);
    expect(inkOf('after')).toEqual(MUTED);
  });
  test(`${kind}: drawn alone, in a plain tag and in a note inside the note`, async () => {
    for (const node of [
      <RowNote>{part()}</RowNote>,
      <RowNote><span>before {part()}</span></RowNote>,
      <RowNote>before <RowNote>{part()}</RowNote></RowNote>,
      <RowNote>before {[<b key="b">bold</b>, <span key="p">{part()}</span>]}</RowNote>,
    ]) {
      const f = flat(await draw(node));
      expect(f).toContain(shown);
      expect(f.replace('before', '').trim()).not.toBe('');
      await t?.dispose(); t = null;
    }
  });
}

test('a meter that fills its row: beside words and alone; in a plain tag or an inner note there is no row to fill, and the words stay', async () => {
  const meter = <Meter size="fill" value={50} label="Used" />;
  for (const node of [<RowNote>before {meter}</RowNote>, <RowNote>{meter}</RowNote>]) {
    expect(await draw(node)).toContain('█');
    await t?.dispose(); t = null;
  }
  for (const node of [<RowNote><span>before {meter}</span></RowNote>, <RowNote>before <RowNote>{meter}</RowNote></RowNote>]) {
    expect(await draw(node)).toContain('before');
    await t?.dispose(); t = null;
  }
});

test('a button beside words is pressed: Tab reaches it, Enter runs it', async () => {
  let pressed = 0;
  await draw(<RowNote>The agent is old. <Restart onPress={() => { pressed++; }} /></RowNote>);
  t!.mockInput.pressTab();
  await t!.settle();
  expect(focused()).toBe('Restart');
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(pressed).toBe(1);
});

test('tag with a tip: Tab reaches it and its reason shows', async () => {
  expect(await draw(<RowNote>Kept <Tag tip="Hoody added it">by Hoody</Tag></RowNote>)).not.toContain('Hoody added it');
  t!.mockInput.pressTab();
  expect(await t!.settle()).toContain('Hoody added it');
});

const NOW = Date.now();
/** Inline parts of the kit among words. */
const RUNS: Readonly<Record<string, () => ReactNode>> = {
  'a time': () => <>Added by a person of the team, last used <When at={NOW} text="3 minutes ago" /> on another computer of theirs</>,
  'an icon': () => <><Icon name="info" size="sm" /> Everything on the computer is copied, also the files that are not in a folder</>,
  'keys': () => <><Kbd>j</Kbd> <Kbd>k</Kbd> move through the questions of this page, one after the other, also in a list</>,
  'a tag': () => <><Tag>Fact</Tag> Something the Bot was told once and keeps in mind for every later talk with it</>,
  'a state': () => <>The server is <StatusPill tone="ok">Running</StatusPill> and takes new computers for everyone in the team</>,
  'a country': () => <>The machine stands in <CountryFlag code="SG">Singapore</CountryFlag> and moves to another place on request</>,
  'an outside link': () => <>These rules hold for every program, read them at <ExtLink url="https://example.com">example.com</ExtLink> first</>,
  'plain tags and a line break': () => <><b>One</b> sentence with <bdi>names in it</bdi>, long enough for two lines<br /><span>and a second</span></>,
  'a note inside': () => <><RowNote>3 files, 12 MB</RowNote> · <RowNote>waiting since yesterday evening for their storage</RowNote></>,
};
for (const [name, words] of Object.entries(RUNS)) {
  test(`words with ${name}: one run, as a Text of the same`, async () => {
    const run = await draw(<Text colour="muted">{words()}</Text>, 40);
    await t?.dispose(); t = null;
    expect(await draw(<RowNote>{words()}</RowNote>, 40)).toBe(run);
    // It wraps: more than one line is drawn.
    expect(run.split('\n').filter((l) => l.trim() !== '').length).toBeGreaterThan(1);
  });
}

test('long words beside a part wrap inside the note\'s width and lose nothing', async () => {
  const long = 'This computer runs an older agent that cannot take a key with fewer rights than the whole Bot has.';
  const f = await draw(<RowNote>{long} <TextButton onPress={none}>Restart</TextButton></RowNote>, 40);
  expect(flat(f)).toBe(`${long} Restart`);
  for (const line of f.split('\n')) expect(line.trimEnd().length).toBeLessThanOrEqual(40);
});

test('inside a run of text only the words are drawn', async () => {
  const f = await draw(<Text>see <RowNote>the note <TextButton onPress={none}>Change</TextButton></RowNote></Text>);
  expect(flat(f)).toBe('see the note Change');
});

test('inside a run of text an id in a part\'s words stays hidden', async () => {
  const f = await draw(<Text>see <RowNote>the box <Link href="/logs">{ID}</Link></RowNote></Text>);
  expect(f).toContain('see');
  expect(f).not.toContain(ID);
});

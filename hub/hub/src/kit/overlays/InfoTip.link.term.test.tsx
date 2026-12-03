// InfoTip in the terminal draws the web's one place to go (`link`) after its text, and following it runs `onPress` first
// (the web's InfoTip.link.test.tsx).
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot, Pressable, Text } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { InfoTip } from './InfoTip';

const wait = (ms = 15) => new Promise((r) => setTimeout(r, ms));

function Page({ log }: { log: string[] }) {
  return (
    <>
      <Pressable autoFocus onPress={() => log.push('page')}>{({ focused }) => <Text inverse={focused}>[Page]</Text>}</Pressable>
      <InfoTip text="Set up as RAID 0." subject="RAID 0" link={{ href: '/support?new=1', label: 'Ask for RAID 1', onPress: () => log.push('prefill') }} />
    </>
  );
}

test('link: a pinned tip shows the link after its text; Tab reaches it and Enter runs onPress', async () => {
  const log: string[] = [];
  const t = await drawTest(<FocusRoot><OverlayHost><Page log={log} /></OverlayHost></FocusRoot>, { width: 80, height: 24 });
  t.mockInput.pressTab();
  await wait();
  await t.mockInput.typeText('?');
  await wait();
  const f = await t.settle();
  expect(f).toContain('Set up as RAID 0.');
  expect(f).toContain('Ask for RAID 1');
  expect(f.indexOf('Set up as')).toBeLessThan(f.indexOf('Ask for RAID 1'));
  t.mockInput.pressTab();
  await wait();
  t.mockInput.pressEnter();
  await wait(40);
  await t.settle();
  expect(log).toEqual(['prefill']);
  t.renderer.destroy();
});

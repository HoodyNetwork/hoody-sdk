// Vitest: a computer with no access rules says so on its place Access, from the row of places: a warn icon, and a sentence
// (the item's description, and its tip) that says anyone with the address can open its programs, and that access rules let
// you choose who gets in. Access itself says under its first sentence which devices and networks see the address, DNS
// included, and that rules decide who gets in. A computer with rules, or whose access could not be
// checked, has none of it; a read newer than the list row that shows rules (a save made here, a project rule the list
// does not show yet) takes the warning off. Escape on the tip shuts the tip only, never the opened computer. The
// padlock offers Set access rules only to a sign-in that may set them.
import { beforeEach, describe, expect, it } from 'vitest';
import { queryClient } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { forgetRulesChanged } from './data';
import { computers, resetAccess } from './fixtures';
import { access, handleOf, selOf } from './logic';
import page from './page';
import accStrings from './parts/AccessDrawer.strings.en.json';
import strings from './strings.en.json';
import { nowSays, permissionsTesting, SLOW } from './permissions.testing';

const { asItStands, openPermissions } = permissionsTesting({ renderPage, screen, userEvent, waitFor });

const open = computers.find((c) => access(c).state === 'open');
const ruled = computers.find((c) => access(c).state === 'set');
if (!open || !ruled) throw new Error('fixture computers with and without access rules');

const COLD = { timeout: 30000 };
const accessTab = () => screen.findByRole('tab', { name: strings['place.access'] }, COLD);
const accessTabNow = () => screen.getByRole('tab', { name: strings['place.access'] });
const warned = (tab: HTMLElement) => tab.hasAttribute('aria-describedby') || tab.querySelector('svg') !== null;

/** In each language: anyone with the address can open the programs, and the words for who gets in. */
const SAYS: Readonly<Record<string, readonly [anyone: RegExp, getsIn: RegExp]>> = {
  ar: [/لأي شخص لديه العنوان فتح برامج/, /من يدخل/],
  de: [/Wer die Adresse kennt, kann die Programme .*öffnen/, /wer hineinkommt/],
  en: [/anyone with the address can open this computer's programs/, /who gets in/],
  es: [/quien tenga la dirección puede abrir los programas/, /quién entra/],
  fr: [/toute personne qui possède l’adresse peut ouvrir les programmes/, /qui peut entrer/],
  id: [/siapa pun yang memiliki alamatnya dapat membuka program/, /siapa yang bisa masuk/],
  it: [/chiunque abbia l’indirizzo può aprire i programmi/, /chi entra/],
  ja: [/アドレスを知っている人は誰でも、.*プログラムを開けます/, /開ける人を自分で選べる|誰が入れるか/],
  ko: [/주소를 아는 사람은 누구나 .*프로그램을 열 수 있어요/, /누가 들어올지/],
  'pt-BR': [/qualquer pessoa com o endereço pode abrir os programas/, /quem entra/],
  tr: [/adresi bilen herkes .*programlarını açabilir/, /Kimin gir/],
  'zh-Hans': [/任何知道地址的人都可以打开.*程序/, /谁可以进入/],
};

describe('computers: Access warns while there are no access rules', () => {
  beforeEach(() => { resetAccess(); forgetRulesChanged(); });

  it('no rules: a warn icon on the item, and who can get in as its description', async () => {
    await renderPage(page, { path: `/computers?sel=${handleOf(open)}` });
    const tab = await accessTab();
    expect(tab).toHaveAccessibleDescription(strings['tab.permissions.warn']);
    expect(tab.querySelector('svg')).not.toBeNull();
    expect(strings['tab.permissions.warn']).toMatch(/^No access rules yet: .*We recommend setting them/);
  }, 40000);

  it('rules set: no icon, no description', async () => {
    await renderPage(page, { path: `/computers?sel=${handleOf(ruled)}` });
    expect(warned(await accessTab())).toBe(false);
  }, 40000);

  it('access that could not be checked: no warning either', async () => {
    const atlas = computers.find((c) => c.name === 'atlas')!;
    await renderPage(page, { path: `/computers?sel=${handleOf(atlas)}`, state: 'scopeUnknown' });
    expect(warned(await accessTab())).toBe(false);
  }, 40000);

  it('the open rules read fresh keep the warning, and Access says under its sentence who sees the address and who gets in', async () => {
    const plain = await openPermissions(open);
    await within(plain).findByText(nowSays('anyone', open), undefined, COLD);
    expect(plain).toHaveTextContent(accStrings['perm.why.trust']);
    expect(warned(await accessTab())).toBe(true);
  }, 40000);

  it('a project rule the list does not show yet (a newer read) takes the warning off', async () => {
    const moved = await openPermissions(open, 'accessScopeMoved');
    await within(moved).findByText(accStrings['acc.adv.projectIn'], undefined, COLD);
    // The page may read its list again while it opens: read the project's rules once more, so that this read is the newer one.
    await act(async () => { await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('"accessScope"') }); });
    await waitFor(() => expect(warned(accessTabNow())).toBe(false), SLOW);
  }, 80000);

  it('rules saved here (Only my internet address, read back) take the warning off', async () => {
    const d = await openPermissions(open);
    await within(d).findByText(nowSays('anyone', open), undefined, COLD);
    expect(warned(await accessTab())).toBe(true);
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(accStrings['acc.myIp']) }));
    await within(d).findByText(/Singapore/, undefined, SLOW);
    await userEvent.click(within(d).getByRole('button', { name: accStrings['acc.save'] }));
    const ask = await screen.findByRole('alertdialog');
    await userEvent.click(within(ask).getByRole('button', { name: accStrings['acc.confirm.go'] }));
    await within(d).findByText(accStrings['acc.saved'], undefined, SLOW);
    await waitFor(() => expect(warned(accessTabNow())).toBe(false), SLOW);
    expect(d).not.toHaveTextContent(accStrings['perm.why.trust']);
  }, 80000);

  // Without the tip's own Escape, the key went on to the page's Escape: focus left the row, or the computer closed. The
  // tip takes it alone.
  it('the arrow keys reach Access past the other places without leaving the computer, and Escape on its tip shuts the tip only', async () => {
    asItStands();
    const r = await renderPage(page, { path: `/computers?sel=${handleOf(open)}` });
    const tab = await accessTab();
    await userEvent.click(screen.getByRole('tab', { name: strings['tab.overview'] }));
    const steps = screen.getAllByRole('tab').indexOf(tab) - screen.getAllByRole('tab').indexOf(screen.getByRole('tab', { name: strings['tab.overview'] }));
    expect(steps).toBeGreaterThan(0);
    await userEvent.keyboard('{ArrowRight}'.repeat(steps));
    await waitFor(() => expect(accessTabNow()).toHaveFocus(), SLOW);
    expect(await screen.findByRole('tooltip', undefined, SLOW)).toHaveTextContent(strings['tab.permissions.warn']);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull(), SLOW);
    expect(accessTabNow()).toHaveFocus();
    expect((r.router.state.location.search as Record<string, unknown>).sel).toBe(selOf(open));
  }, 40000);

  it('a sign-in that may not read or set rules: the padlock in the list says what an open computer asks of you, and offers neither', async () => {
    await renderPage(page, { path: '/computers', state: 'limited' });
    const lock = await screen.findByRole('button', { name: `Access of ${open.name}: ${strings['access.open']}` }, COLD);
    await userEvent.click(lock);
    const pop = await screen.findByRole('dialog', { name: strings['access.title'] }, SLOW);
    expect(pop).toHaveTextContent(strings['access.open.body'].replace('{{name}}', open.name));
    expect(within(pop).queryByRole('button', { name: strings['access.view'] })).toBeNull();
    expect(within(pop).queryByRole('button', { name: strings['access.setRules'] })).toBeNull();
  }, 40000);

  it('every language: the warning says anyone with the address can open the programs and that rules choose who gets in; Access names DNS and says that rules decide it', () => {
    const row = import.meta.glob<{ default: Record<string, string> }>('./strings.*.json', { eager: true });
    const own = import.meta.glob<{ default: Record<string, string> }>('./parts/AccessDrawer.strings.*.json', { eager: true });
    expect(Object.keys(row)).toHaveLength(12);
    expect(Object.keys(own)).toHaveLength(12);
    expect(Object.keys(SAYS)).toHaveLength(12);
    for (const [lang, [anyone, getsIn]] of Object.entries(SAYS)) {
      const warn = row[`./strings.${lang}.json`]?.default['tab.permissions.warn'];
      expect(warn, lang).toMatch(anyone);
      expect(warn, lang).toMatch(getsIn);
      const why = own[`./parts/AccessDrawer.strings.${lang}.json`]?.default['perm.why.trust'];
      expect(why, lang).toContain('DNS');
      expect(why, lang).toMatch(getsIn);
    }
  });
});

// The Start here card's facts and words, for both drawings (StartHere.tsx, StartHere.term.tsx): which of the three
// steps are done (start.ts), what each one says, and the one button of the step that is next.
import { hostEnv, portAddress, useAnyBot, useComputerOpened, useCore, useCurrentComputer } from '@core';
import { useStrings, type IconName } from '@kit';
import { useEffect, useRef } from 'react';
import { links as bots } from '../../bots/links';
import { links as computers } from '../../computers/links';
import { useStepWords } from '../../onboarding/links';
import type { Overview, SetupKind, useRetrySetup } from '../data';
import type { HomeMode } from '../logic';
import homeStrings from '../strings.en.json';
import { openCase, setupMoves, startFacts, startSteps, type StartId, type StartState } from './start';
import strings from './start.strings.en.json';
import { usePageTarget } from './usePageTarget';
import { useWidgetPrefs } from './useWidgetPrefs';

/** The setup states the setup panel draws. */
export type PanelKind = Exclude<SetupKind, 'unavailable' | 'paidReserved' | 'replacing' | 'owned'>;

/** The free server's claim as its holder has it, the setup panel or the dashboard (its one send, its lock). `trouble`:
 *  the last press failed or its answer was lost, and a banner beside the card says so. */
export interface StartClaim { press: () => void; busy: boolean; isDisabled: boolean; trouble: boolean }
/** The claim from Home's one send of it (data.ts useRetrySetup). */
export const claimOf = (retry: ReturnType<typeof useRetrySetup>): StartClaim =>
  ({ press: () => retry.mutate(), busy: retry.isPending, isDisabled: retry.locked, trouble: retry.locked || retry.blocked !== undefined || retry.data?.outcome === 'failed' });

export interface StartButton {
  label: string;
  /** The accessible name, when the label had to be cut. */
  name?: string;
  icon: IconName;
  /** The screen's one primary; false while another control holds it (a stopped computer's Start). */
  primary: boolean;
  /** A place in the Hub, or the claim's press. */
  href?: string;
  claim?: StartClaim;
}
export interface StartItem {
  id: StartId;
  state: StartState;
  title: string;
  /** Empty: nothing to add to the title. */
  text: string;
  button?: StartButton;
  /** The address of the computer's terminal, opened in a tab of its own. */
  terminal?: string;
  /** The step goes on without the person ("In progress", "On the waiting list"): nobody is told that it needs them. */
  waits?: true;
}
export interface StartCard { items: readonly StartItem[]; done: number }
type Said = Pick<StartItem, 'text' | 'button' | 'terminal' | 'waits'>;

const cut = (name: string): string => (name.length > 24 ? `${name.slice(0, 23)}…` : name);

/** The card, or null when it has nothing to say. `setup`: the state the setup screen shows now; `claim`: the press that
 *  claims the free server where one can be claimed; `buy`: the first offer of the setup panel, where that is the way on;
 *  `stopped`: the page no longer checks on a server being set up. The person's own Hide is not applied here (start.ts
 *  startHidden). */
export function useStart({ ov, mode, setup, claim, buy, stopped = false }: { ov: Overview; mode: HomeMode; setup?: PanelKind | 'owned'; claim?: StartClaim; buy?: { label: string; href: string } | null; stopped?: boolean }): StartCard | null {
  const t = useStrings(strings);
  const th = useStrings(homeStrings);
  // The Bot step is called what Get started's list of first steps calls it.
  const stepWords = useStepWords();
  const { setFlag } = useWidgetPrefs();
  const openedId = useComputerOpened();
  // The Bots of the shown realm. One of them is the account's; none of them says nothing of its other realms.
  const inRealm = useAnyBot();
  const anyBot = inRealm === false && !ov.realm.all ? undefined : inRealm;
  // A failed refresh does not make a known answer unknown again: the last one stands while this Home is shown.
  // It is the shown account's: another account starts from "not known".
  const who = useCore().account ?? '';
  const known = useRef<{ who: string; bot: boolean | undefined }>({ who, bot: undefined });
  if (known.current.who !== who) known.current = { who, bot: undefined };
  if (anyBot !== undefined) known.current.bot = anyBot;
  const bot = ov.botMade ? true : known.current.bot;
  const remember = anyBot === true && !ov.shared && ov.prefsRead === true && !ov.botMade;
  useEffect(() => {
    if (remember) setFlag('botMade');
  }, [remember, setFlag]);
  const computer = ov.computers.find((c) => c.id === ov.pickedId);
  const current = useCurrentComputer();
  const create = usePageTarget('computers', computers.create);
  const list = usePageTarget('computers', computers.list);
  const page = usePageTarget('computers', computer ? computers.item(computer.handle) : computers.list);
  const desktop = usePageTarget('computers', computer ? computers.desktop(computer.handle) : computers.list);
  const newBot = usePageTarget('bots', bots.newBot());

  const facts = startFacts({
    account: !ov.shared,
    prefsRead: ov.prefsRead === true,
    mode,
    computers: ov.computers.length,
    newcomer: ov.onboarding || ov.firstMaking === true,
    opened: openedId !== null,
    settled: ov.settled === true,
    bot,
    ...(setup ? { setup } : {}),
    ...(ov.setupComing ? { coming: true } : {}),
    ...(ov.setupUnknown ? { setupUnknown: true } : {}),
    ...(ov.setupPreparing ? { preparing: true } : {}),
    ...(ov.setupInviteAllowed === false ? { inviteAllowed: false } : {}),
    ...(ov.noComputer ? { noComputer: ov.noComputer } : {}),
  });
  if (!facts) return null;

  // The panel says that the page stopped checking and offers the check: nothing here says "In progress" then.
  const halted = stopped && setup === 'provisioning';
  const web = hostEnv().browserPage === true;
  const steps = startSteps(facts);
  // A load that does not serve Bots has nothing to offer for the last step.
  if (!newBot && steps.find((x) => x.state === 'now')?.id === 'bot') return null;
  const name = computer?.name ?? '';
  const named = { name };
  // A link that reaches only the page, not the place in it, is named as the page.
  const to = (target: { href: string; asPage: boolean } | null, button: Omit<StartButton, 'href'>, asPage: 'intro.openPage' | 'actions.bot.page' = 'intro.openPage'): Pick<Said, 'button'> =>
    target ? { button: target.asPage ? { label: th(asPage), icon: button.icon, primary: button.primary, href: target.href } : { ...button, href: target.href } } : {};

  const server = (state: StartState): Said => {
    if (state === 'done') {
      // The label of a server without a name of its own holds the city already.
      const { server: where = '', city = '' } = computer ?? {};
      return { text: (city && !where.includes(city) ? [where, city] : [where]).filter(Boolean).join(', ') || t('server.done') };
    }
    // The setup panel under the card says what happens now, in its title: the step never says that a second time.
    // The first offer's button stands here, on the first screen of a phone too: the offers begin under the panel's words.
    const go: Pick<Said, 'button'> = buy ? { button: { ...buy, icon: 'arrow-right', primary: true } } : {};
    // Beside a step that goes on by itself the button is a second way, and the words say so.
    const onItsOwn = (state: string): Said => ({ text: buy ? t('server.skip', { state }) : state, waits: true, ...go });
    if (setup === 'waiting') return onItsOwn(t('server.waiting'));
    // Where the person picks how to get one (a paid server, an invite code), the step points at the card below.
    if (setup === 'invite' || setup === 'inviteFailed' || setup === 'reviewDenied' || setup === 'mailbox') return { text: t('server.below'), ...go };
    if (setup && setup !== 'heldClaim') return setupMoves(setup) && !halted ? onItsOwn(t('busy')) : { text: '', ...go };
    // Only the claim's own press gets the server (the create form needs one to be there). After a press that did not
    // work the banner says so, and the step no longer says that the server is ready.
    return { text: claim?.trouble ? '' : t('server.ready'), ...(claim ? { button: { label: th('setup.heldClaim.claim'), icon: 'arrow-right', primary: true, claim } } : {}) };
  };
  const open = (state: StartState): Said => {
    if (state === 'done') {
      const was = ov.computers.find((c) => c.id === openedId)?.name;
      return { text: was ? t('computer.done', { name: was }) : t('computer.doneAny') };
    }
    if (state === 'later') return { text: t('computer.later') };
    if (mode === 'setup') return setup === 'stalled' || halted ? { text: '' } : { text: t('busy'), waits: true };
    if (ov.computers.length === 0) return { text: t('computer.none'), ...to(create, { label: th('action.getComputer'), icon: 'plus', primary: true }) };
    if (!computer) return { text: t('computer.pick'), ...to(list, { label: th('intro.openPage'), icon: 'arrow-right', primary: false }) };
    const is = openCase(computer.displayState);
    if (is === 'starting') return { text: t('computer.starting', named), waits: true };
    if (is !== 'running') {
      return { text: t(is === 'stopped' ? 'computer.stopped' : 'computer.down', named), ...to(page, { label: t('computer.show', { name: cut(name) }), name: t('computer.show', named), icon: 'arrow-right', primary: false }) };
    }
    // On the web the button leads to the computer's desktop inside the Hub (it is then on screen, so the step is done);
    // a terminal cannot draw one, so there it leads to the computer's page. The terminal opens in a tab of its own.
    const mine = current?.container.id === computer.id ? current : undefined;
    const terminal = mine ? portAddress(mine.project, mine.container, 1, 'terminal') : '';
    return {
      text: t(web ? 'computer.running' : 'computer.running.term', named),
      ...to(web ? desktop : page, { label: th('intro.open', { name: cut(name) }), name: th('intro.open', named), icon: 'arrow-right', primary: true }),
      ...(terminal ? { terminal } : {}),
    };
  };
  const make = (state: StartState): Said => {
    if (state === 'done') return { text: t('bot.done') };
    // On the web the box above asks what the first Bot should do as soon as the computer runs: the step says what a Bot is, not that it has to wait.
    if (state === 'later' && web && computer && openCase(computer.displayState) === 'running') return { text: t('bot.text') };
    if (state === 'later') return { text: steps[0]?.state === 'now' ? t('bot.last') : name ? t('bot.later', named) : t('bot.laterAny') };
    // A stopped computer's Start (on its card) is the screen's primary then.
    return { text: t('bot.text'), ...to(newBot, { label: th('actions.bot'), icon: 'plus', primary: !computer || openCase(computer.displayState) !== 'stopped' }, 'actions.bot.page') };
  };
  const say = { server, computer: open, bot: make };
  const items = steps.map(({ id, state }): StartItem => ({ id, state, title: id === 'bot' ? stepWords.bot : t(id), ...say[id](state) }));
  return { items, done: steps.filter((x) => x.state === 'done').length };
}

/** The card holds the screen's one primary button. */
export const startHoldsPrimary = (card: StartCard | null): boolean => !!card?.items.some((x) => x.button?.primary);

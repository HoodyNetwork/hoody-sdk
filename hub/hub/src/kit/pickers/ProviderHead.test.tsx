// Vitest: a window for connecting one provider. Its (?) says who runs what and links the maker's terms; its steps follow what the
// person did; the code to type stands there at once; and the window around takes its one title from the step inside.
import type { ReactNode } from 'react';
import { act, render, screen, userEvent, within } from '@app/testing';
import type * as Core from '@core';
import { bootFixtureCore, fixtureWorld, type Target } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Drawer } from '../overlays/Drawer';
import { useWindowHead } from '../overlays/windowHead';
import { PlanSignIn } from './PlanSignIn';
import plan from './PlanSignIn.strings.en.json';
import { CLAUDE, GEMINI } from './providerColours';
import { providerFigure, providerTitleMark } from './providerFigure';
import { ProviderHelp } from './ProviderHead';
import strings from './ProviderHead.strings.en.json';
import { DeviceCode } from './SignInSteps';

const lock = vi.hoisted(() => ({ count: 0, listeners: new Set<() => void>() }));
const j = vi.hoisted(() => ({ view: {} as Record<string, unknown> }));
vi.mock('@core', async (original) => {
  const real = await original<typeof Core>();
  const job = { watch: () => () => undefined, subscribe: () => () => undefined, view: () => j.view, start: () => undefined, reset: () => undefined, drawn: () => undefined, send: async () => 'taken', check: async () => false };
  return {
    ...real, plan: { ...real.plan, planJob: () => job },
    lockCount: () => lock.count,
    onLockChange: (l: () => void) => { lock.listeners.add(l); return () => { lock.listeners.delete(l); }; },
  };
});
const atlas = fixtureWorld.current;
const target: Target = { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } };
const link = (url: string, code = 'open') => ({ at: 'link', why: null, doing: null, url, term: 7, code, note: null, doneAt: null });
const now = () => within(screen.getByRole('list', { name: strings.steps })).getAllByRole('listitem').find((li) => li.getAttribute('aria-current') === 'step')?.textContent;

beforeEach(() => bootFixtureCore({}));

describe('the (?) of a provider', () => {
  it('Claude: the whole text, with the computer by its name, and the link to the terms', async () => {
    render(<ProviderHelp id="anthropic" computer="atlas" />);
    await userEvent.click(screen.getByRole('button', { name: strings['about.anthropic'] }));
    expect(await screen.findByText("You run Claude Code, Anthropic's own program, on atlas. That is your own cloud computer, rented through Hoody. You sign in with your own Claude account. Anthropic's terms allow this.")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: new RegExp(strings['terms.anthropic']) })).toHaveAttribute('href', 'https://code.claude.com/docs/en/legal-and-compliance');
  });

  it('a provider whose plan runs in no program of its maker has none', () => {
    render(<ProviderHelp id="openai" computer="atlas" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('the maker\'s mark in the head', () => {
  it('Claude and Gemini in their own colours, OpenAI in the text colour, on the scene and before the title alike', () => {
    for (const draw of [providerFigure, providerTitleMark]) {
      const claude = render(<>{draw('anthropic', 'Claude')}</>);
      expect(claude.container.querySelector('[style]')).toHaveStyle({ color: CLAUDE });
      claude.unmount();
      // Two at once: each keeps its own colours.
      const gemini = render(<>{draw('google', 'Gemini')}{draw('google', 'Gemini')}</>);
      const ids = [...gemini.container.querySelectorAll('linearGradient')].map((g) => g.id);
      expect(new Set(ids).size).toBe(6);
      const fills = [...gemini.container.querySelectorAll('path[fill]')].map((p) => p.getAttribute('fill'));
      expect(fills.filter((f) => f === GEMINI.ground)).toHaveLength(2);
      expect(fills.filter((f) => f!.startsWith('url(')).sort()).toEqual(ids.map((x) => `url(#${x})`).sort());
      gemini.unmount();
      const openai = render(<>{draw('openai', 'OpenAI')}</>);
      expect(openai.container.querySelector('svg[fill="currentColor"] path')).not.toBeNull();
      openai.unmount();
    }
  });

  it('it adds nothing to the window\'s name', async () => {
    render(<Drawer isOpen resizeKey="ai-connect" title="Connect Claude" titleMark={providerTitleMark('anthropic', 'Claude')} noSign figure={providerFigure('anthropic', 'Claude')} onOpenChange={() => undefined}><p>x</p></Drawer>);
    expect(await screen.findByRole('dialog', { name: 'Connect Claude' })).toBeInTheDocument();
  });
});

describe('the steps of a sign-in', () => {
  it.each(['claude', 'antigravity'] as const)('%s: opening the page is first and the one loud button; its link taken, pasting the code is next', async (member) => {
    j.view = link('https://claude.ai/oauth/authorize?x=1');
    render(<PlanSignIn member={member} target={target} realm="global" computer="atlas" />);
    const open = () => screen.getByRole('link', { name: plan[`open.${member}`] });
    expect(now()).toContain(strings['step.open']);
    expect(open()).toHaveAttribute('data-variant', 'primary');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Copy link' }));
    expect(now()).toContain(strings['step.paste']);
    expect(open()).toHaveAttribute('data-variant', 'secondary');
  });

  it('a new link begins at the first step again', async () => {
    j.view = link('https://claude.ai/oauth/authorize?x=1');
    const at = () => <PlanSignIn member="claude" target={target} realm="global" computer="atlas" />;
    const r = render(at());
    await userEvent.setup().click(screen.getByRole('button', { name: 'Copy link' }));
    expect(now()).toContain(strings['step.paste']);
    j.view = link('https://claude.ai/oauth/authorize?x=2');
    r.rerender(at());
    expect(now()).toContain(strings['step.open']);
  });

  it('and with Space', async () => {
    j.view = link('https://claude.ai/oauth/authorize?x=1');
    render(<PlanSignIn member="claude" target={target} realm="global" computer="atlas" />);
    act(() => screen.getByRole('button', { name: 'Copy link' }).focus());
    await userEvent.setup().keyboard(' ');
    expect(now()).toContain(strings['step.paste']);
  });

  it('by the keyboard too: the link copied with Enter is a link taken', async () => {
    j.view = link('https://claude.ai/oauth/authorize?x=1');
    render(<PlanSignIn member="claude" target={target} realm="global" computer="atlas" />);
    const u = userEvent.setup();
    act(() => screen.getByRole('button', { name: 'Copy link' }).focus());
    await u.keyboard('{Enter}');
    expect(now()).toContain(strings['step.paste']);
  });

  it.each([
    ['being sent', { code: 'sending' }],
    ['being looked at', { code: 'checking' }],
    ['typed, and Enter is still to be pressed', { code: 'checking', note: 'typed' }],
    ['given, and its answer was lost', { code: 'maybe' }],
    ['refused', { note: 'again' }],
  ])('a code %s: the second step, never "Done" and never the page again', (_n, over) => {
    j.view = { ...link('https://claude.ai/oauth/authorize?x=1'), ...over };
    render(<PlanSignIn member="claude" target={target} realm="global" computer="atlas" />);
    expect(now()).toContain(strings['step.paste']);
  });

  const device = (over: { link?: string | null; noLink?: string | null }) => (
    <DeviceCode link={'link' in over ? over.link! : 'https://auth.openai.com/codex/device'} open="Open" gives="" code={null} label="Your code" onWipe={() => undefined} more={null} noLink={over.noLink ?? null} quiet="Waiting" />
  );
  it('OpenAI: a new page begins at the first step again; one begun elsewhere has its page open already', async () => {
    const r = render(device({}));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Copy link' }));
    expect(now()).toContain(strings['step.enter']);
    r.rerender(device({ link: 'https://auth.openai.com/codex/other' }));
    expect(now()).toContain(strings['step.open']);
    r.rerender(device({ link: null }));
    expect(now()).toContain(strings['step.enter']);
    r.rerender(device({ link: null, noLink: 'Open it yourself.' }));
    expect(now()).toContain(strings['step.open']);
  });

  it('OpenAI: the code stands there at once, without a press', () => {
    render(<DeviceCode link="https://auth.openai.com/codex/device" open="Open" gives="" code="ABCD-1234" label="Your code" onWipe={() => undefined} more={null} noLink={null} quiet="Waiting" />);
    expect(screen.getByText('ABCD-1234')).toBeVisible();
    expect(now()).toContain(strings['step.open']);
  });
});

it('the code that stands open goes when the Hub locks', () => {
  const wiped = vi.fn();
  render(<DeviceCode link={null} open="Open" gives="" code="ABCD-1234" label="Your code" onWipe={wiped} more={null} noLink={null} quiet="Waiting" />);
  expect(screen.getByText('ABCD-1234')).toBeVisible();
  act(() => { lock.count += 1; for (const l of [...lock.listeners]) l(); });
  expect(screen.queryByText('ABCD-1234')).toBeNull();
  expect(wiped).toHaveBeenCalled();
});

describe('the head a step gives', () => {
  type Give = { id: string; title: string; computer?: string; onBack?: () => void };
  function Step({ id, title, computer = 'atlas', onBack = () => undefined }: Give) {
    useWindowHead(`${id}\n${computer}`, { title, actions: <span>about {computer}</span>, onBack, backLabel: 'Back to models' });
    return <p>{title}: the step</p>;
  }
  const win = (steps: ReactNode, placement?: 'inline') => <Drawer isOpen resizeKey="ai-connect" title="Connect a provider" onOpenChange={() => undefined} {...(placement ? { placement } : {})}>{steps}</Drawer>;

  it('two that overlap: the one before, on its way out, does not take the next one\'s head', async () => {
    const r = render(win([<Step key="a" id="a" title="Connect Claude" />]));
    await screen.findByRole('dialog', { name: 'Connect Claude' });
    r.rerender(win([<Step key="a" id="a" title="Connect Claude" />, <Step key="b" id="b" title="Connect Gemini" />]));
    r.rerender(win([<Step key="b" id="b" title="Connect Gemini" />]));
    expect(screen.getByRole('dialog', { name: 'Connect Gemini' })).toBeInTheDocument();
  });

  it('the same step for another computer: its controls name that one, and Back is the way back of now', async () => {
    const [first, second] = [vi.fn(), vi.fn()];
    const r = render(win(<Step id="a" title="Connect Claude" onBack={first} />));
    await screen.findByText('about atlas');
    r.rerender(win(<Step id="a" title="Connect Claude" computer="borealis" onBack={second} />));
    expect(screen.getByText('about borealis')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Back to models' }));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });

  it('the press that closes the window ends the step too: on its way out the head stays the step\'s', async () => {
    const at = (isOpen: boolean) => <Drawer isOpen={isOpen} resizeKey="ai-connect" title="Connect a provider" onOpenChange={() => undefined}>{isOpen ? <Step id="a" title="Connect Claude" /> : <p>nothing</p>}</Drawer>;
    const r = render(at(true));
    await screen.findByRole('dialog', { name: 'Connect Claude' });
    r.rerender(at(false));
    expect(screen.queryByRole('dialog', { name: 'Connect a provider' })).toBeNull();
    r.rerender(<Drawer isOpen resizeKey="ai-connect" title="Connect a provider" onOpenChange={() => undefined}><p>nothing</p></Drawer>);
    expect(await screen.findByRole('dialog', { name: 'Connect a provider' })).toBeInTheDocument();
  });

  it('an inline card has no way back in its head: it keeps its own title, and the step draws its own', () => {
    render(win(<Step id="a" title="Connect Claude" />, 'inline'));
    expect(screen.getByRole('heading', { name: 'Connect a provider' })).toBeInTheDocument();
  });
});

it('a step in a window gives it its one title and its way back, and leaves both when it goes', async () => {
  const back = vi.fn();
  function Step() {
    const taken = useWindowHead('anthropic', { title: 'Connect Claude', why: 'Claude models', onBack: back, backLabel: 'Back to models' });
    return <p>{taken ? 'taken' : 'on its own'}</p>;
  }
  const at = (step: boolean) => <Drawer isOpen resizeKey="ai-connect" title="Connect a provider" onOpenChange={() => undefined}>{step ? <Step /> : <p>the list</p>}</Drawer>;
  const r = render(at(true));
  const dialog = await screen.findByRole('dialog', { name: 'Connect Claude' });
  expect(within(dialog).getByText('taken')).toBeInTheDocument();
  expect(within(dialog).queryByText('Connect a provider')).toBeNull();
  await userEvent.click(within(dialog).getByRole('button', { name: 'Back to models' }));
  expect(back).toHaveBeenCalledOnce();
  r.rerender(at(false));
  expect(await screen.findByRole('dialog', { name: 'Connect a provider' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Back to models' })).toBeNull();
});

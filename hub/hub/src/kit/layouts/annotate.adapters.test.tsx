// The annotation form on the Settings, Wizard, Canvas and RailPane templates: a theme's arrangement orders and leaves
// out a SettingsPage's sections, leaves named slot props out, and its variant takes the place of the page's own
// `nav` / `variant` / `navAt` prop. Without an arrangement, or with the variant "default", every prop is as given.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PAGE_SPECS, TEMPLATES } from '../theme/v3/catalogue';
import { CANVAS_PRESETS, arrangeItems, arrangedVariant, canvasPreset, orderItems, slotOrder, type ArrangedSlots } from './annotate';
import { SettingsPage, WizardPage, type SettingsSection } from './Layouts';
import s from './Layouts.module.css';
import { RailPane } from './RailPane';
import rs from './RailPane.module.css';

const arr = (slots: Record<string, string[]>, variant?: string): ArrangedSlots => ({
  slots: Object.fromEntries(Object.entries(slots).map(([k, ids]) => [k, ids.map((block) => ({ block }))])),
  ...(variant !== undefined ? { variant } : {}),
});

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
    unobserve() {}
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function show(el: () => ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: el }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

describe('the pure rules', () => {
  it('slotOrder is a string key (equal for equal orders), null without an arrangement; orderItems reads it', () => {
    expect(slotOrder(null, 'tabs')).toBeNull();
    expect(slotOrder(arr({ tabs: ['x.a', 'x.b'] }), 'tabs')).toBe(slotOrder(arr({ tabs: ['x.a', 'x.b'] }), 'tabs'));
    expect(slotOrder(arr({ tabs: [] }), 'tabs')).toBe('');
    expect(slotOrder(arr({}), 'toString')).toBe('');
    const items = [{ id: 'a', block: 'x.a' }, { id: 'own' }, { id: 'b', block: 'x.b' }];
    expect(orderItems(items, null)).toBe(items);
    expect(orderItems(items, '')!.map((x) => x.id)).toEqual(['own']);
    expect(orderItems(items, 'x.b\nx.a')!.map((x) => x.id)).toEqual(['b', 'own', 'a']);
    expect(arrangeItems(items, 'sections', arr({ sections: ['x.b'] }))!.map((x) => x.id)).toEqual(['b', 'own']);
  });
  it('arrangedVariant: only an allowed value; "default", none or an unknown one keep the page prop', () => {
    expect(arrangedVariant(arr({}, 'strip'), ['rail', 'strip'])).toBe('strip');
    expect(arrangedVariant(arr({}, 'default'), ['rail', 'strip'])).toBeUndefined();
    expect(arrangedVariant(arr({}), ['rail', 'strip'])).toBeUndefined();
    expect(arrangedVariant(arr({}, 'flow'), ['rail', 'strip'])).toBeUndefined();
    expect(arrangedVariant(null, ['rail', 'strip'])).toBeUndefined();
  });
  it("canvasPreset: the catalogue's canvas variants, else the page's own", () => {
    expect([...CANVAS_PRESETS]).toEqual([...TEMPLATES.canvas.variants]);
    for (const p of CANVAS_PRESETS) expect(canvasPreset(arr({}, p))).toBe(p);
    expect(canvasPreset(arr({}, 'default'))).toBeUndefined();
    expect(canvasPreset(null)).toBeUndefined();
  });
});

describe('the catalogue', () => {
  it('names the four templates with the slots their props carry', () => {
    expect(TEMPLATES.settings.slots).toEqual(['header', 'notice', 'sections', 'summary', 'faq', 'footer']);
    expect(TEMPLATES.wizard.slots).toEqual(['header', 'notice', 'summary', 'main', 'footNote', 'footer', 'faq', 'aside']);
    expect(TEMPLATES.canvas.slots).toEqual(['tiles']);
    expect(TEMPLATES['rail-pane'].slots).toEqual(['head', 'nav', 'main', 'foot']);
  });
  it('no page arranges them yet: the page specs name only the other templates (so the contract is unchanged)', () => {
    const used = new Set<string>();
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') {
        for (const [k, x] of Object.entries(v)) {
          if (k === 'template' && typeof x === 'string') used.add(x);
          else walk(x);
        }
      }
    };
    walk(PAGE_SPECS);
    expect([...used].sort()).toEqual(['dashboard', 'detail', 'hand', 'list-detail', 'table']);
  });
});

describe('SettingsPage', () => {
  const sections: SettingsSection[] = [
    { id: 'name', title: 'Name', content: <p>n</p>, block: 'x.name' },
    { id: 'own', title: 'Own', content: <p>o</p> },
    { id: 'reply', title: 'Auto-reply', content: <p>r</p>, block: 'x.reply' },
  ];
  const page = (a: ArrangedSlots | null, nav?: 'rail' | 'strip') => () => (
    <div id="hub-main">
      <SettingsPage header={{ title: 'Mailbox' }} notice={<p>the notice</p>} summary={<p>the summary</p>} sections={sections} nav={nav} arrangement={a} blocks={{ notice: 'x.notice', summary: 'x.summary' }} />
    </div>
  );
  const titles = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
  const grid = () => screen.getByRole('navigation', { name: /sections/i }).parentElement!;
  it('without an arrangement: every section, the notice and the summary, the rail', async () => {
    await show(page(null));
    expect(titles()).toEqual(['Name', 'Own', 'Auto-reply']);
    expect(screen.queryByText('the notice')).not.toBeNull();
    expect(screen.queryByText('the summary')).not.toBeNull();
    expect(grid().className).toContain(s.withRail);
  });
  it("a theme's order and omissions; a section without a block keeps its place; the variant is the nav", async () => {
    await show(page(arr({ sections: ['x.reply'], notice: ['x.notice'] }, 'strip')));
    expect(titles()).toEqual(['Auto-reply', 'Own']);
    expect(screen.queryByText('the notice')).not.toBeNull();
    expect(screen.queryByText('the summary')).toBeNull();
    expect(grid().className).toContain(s.navStrip);
  });
  it('the variant "default" keeps the page\'s own nav', async () => {
    await show(page(arr({ sections: ['x.name', 'x.reply'], notice: ['x.notice'], summary: ['x.summary'] }, 'default'), 'strip'));
    expect(titles()).toEqual(['Name', 'Own', 'Auto-reply']);
    expect(grid().className).toContain(s.navStrip);
  });
});

describe('WizardPage', () => {
  const steps = [
    { id: 'what', label: 'What' },
    { id: 'check', label: 'Check' },
  ];
  const page = (a: ArrangedSlots | null) => () => (
    <WizardPage header={{ title: 'New thing' }} steps={steps} current={0} notice={<p>the notice</p>} summary={<p>the summary</p>} footNote={<p>the note</p>} arrangement={a} blocks={{ notice: 'x.notice', summary: 'x.summary', children: 'x.main', footNote: 'x.note' }}>
      <p>the step</p>
    </WizardPage>
  );
  const root = () => screen.getByText('the step').closest(`.${s.wizard}`)!;
  it('without an arrangement: as given, the stepped variant', async () => {
    await show(page(null));
    for (const t of ['the notice', 'the summary', 'the note', 'the step']) expect(screen.queryByText(t), t).not.toBeNull();
    expect(root().className).not.toContain(s.wizardFlow);
  });
  it("a theme's flow variant and omissions", async () => {
    await show(page(arr({ main: ['x.main'], notice: ['x.notice'] }, 'flow')));
    expect(screen.queryByText('the notice')).not.toBeNull();
    expect(screen.queryByText('the summary')).toBeNull();
    expect(screen.queryByText('the note')).toBeNull();
    expect(root().className).toContain(s.wizardFlow);
  });
});

describe('RailPane', () => {
  const rail = (a: ArrangedSlots | null) => (
    <RailPane label="Mail" head={<p>the head</p>} nav={<p>the nav</p>} foot={<p>the foot</p>} arrangement={a} blocks={{ head: 'x.head', nav: 'x.nav', foot: 'x.foot' }}>
      <p>the list</p>
    </RailPane>
  );
  it('without an arrangement: as given, the nav on top', () => {
    render(rail(null));
    for (const t of ['the head', 'the nav', 'the foot', 'the list']) expect(screen.queryByText(t), t).not.toBeNull();
    expect(screen.getByText('the nav').parentElement!.className).not.toContain(rs.navLow);
  });
  it("a theme's nav-bottom variant and omissions", () => {
    render(rail(arr({ nav: ['x.nav'], head: ['x.head'] }, 'nav-bottom')));
    expect(screen.queryByText('the foot')).toBeNull();
    expect(screen.queryByText('the head')).not.toBeNull();
    expect(screen.getByText('the nav').parentElement!.className).toContain(rs.navLow);
  });
});

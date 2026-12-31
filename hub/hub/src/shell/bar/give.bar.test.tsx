// The real bar gives way (give.ts), and "2 computers don't answer" never leaves it with its words: a sign that opens the same window stays.
import fs from 'node:fs';
import path from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { renderPage } from '@app/testing';
import { definePage } from '@kit/page';
import type * as Links from '../pageLinks';
import type * as MenuWork from '../menuWork';
import shell from '../strings.en.json';
import { Bar } from './Bar';
import { STEPS } from './give';
import { WorkPart } from './WorkPart';

const css = fs.readFileSync(path.join(import.meta.dirname, 'bar.module.css'), 'utf8');
const silent = vi.hoisted(() => ({ n: 0, shut: [] as { computer: string }[] }));
vi.mock('../menuWork', async (load) => ({ ...(await load<typeof MenuWork>()), useUnanswered: () => ({ silent: silent.n, shut: silent.shut }) }));
vi.mock('@kit/data/ShutOut', async (load) => ({ ...(await load<object>()), useShutTitle: (of: readonly unknown[]) => (of.length > 0 ? 'the reason' : '') }));
vi.mock('./now/useNow', async (load) => ({ ...(await load<object>()), useNow: () => ({ needs: [], works: [], working: 0, capped: false, counting: false, worksCapped: false }) }));
vi.mock('./now/useOpenFrom', async () => { const { useState } = await import('react'); return { useOpenFrom: (open: boolean) => useState(open) }; });
vi.mock('@kit/nav', async (load) => ({ ...(await load<object>()), useSearchParam: () => [null, () => {}] }));
vi.mock('../pageLinks', async (load) => ({ ...(await load<typeof Links>()), usePageLink: (id: string) => ({ id, href: `/${id}` }) }));

afterEach(() => { cleanup(); silent.n = 0; silent.shut = []; });

it('the bar itself is measured: where nothing has a width it stands at its last step', async () => {
  const Page = () => <Bar onOpenPalette={() => {}} onOpenShortcuts={() => {}} />;
  await renderPage(definePage({ id: 'notes', path: '/notes', title: 'title', layout: 'custom', load: async () => ({ default: Page }), status: 'ready', sensitive: false, strings: { title: 'Notes' } }), { path: '/notes' });
  const bar = await screen.findByRole('banner');
  expect(bar.querySelector('[data-give]')).toHaveAttribute('data-give', String(STEPS));
});

it('computers that do not answer: the button is named by it and holds the words and a sign', () => {
  silent.n = 2;
  render(<WorkPart />);
  const said = shell['top.noAnswer_other'].replace('{{count}}', '2');
  const button = screen.getByRole('button', { name: said });
  expect(button).toHaveTextContent(said);
  expect(button.querySelector('svg')).not.toBeNull();
});

it('kept out by access rules: the button says that reason, and one that is only silent comes before it', () => {
  silent.shut = [{ computer: 'c1' }];
  const v = render(<WorkPart />);
  expect(screen.getByRole('button', { name: 'the reason' })).toHaveTextContent('the reason');
  silent.n = 1;
  v.rerender(<WorkPart key="again" />);
  expect(screen.getByRole('button', { name: shell['top.noAnswer_one'].replace('{{count}}', '1') })).toBeInTheDocument();
});

it('from step 4 on the sign takes the place of the words, and the button itself is not hidden', () => {
  const from4 = css.split('\n').filter((l) => l.startsWith(".in:is([data-give='4']"));
  expect(from4.some((l) => l.endsWith('.tools .quiet { display: none; }'))).toBe(true);
  expect(from4.some((l) => l.endsWith('.quietSign { display: inline-flex; }'))).toBe(true);
  expect(css).not.toMatch(/\[data-give[^{]*\.tool\[data-quiet\]/);
});

it('nothing to say: no button', () => {
  render(<WorkPart />);
  expect(screen.queryByRole('button')).toBeNull();
});

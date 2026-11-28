// Behaviour contract of PlanCard, run on the web and in the terminal (src/term/scenario): a group named by
// the plan with its name as a heading, the fold of further specs, the error state's retry, and what loading and error
// leave out. The tone is a look (web: colour; terminal: border colour, ground and a heavy accent border), pinned by
// PlanCard.term.test.tsx and the web PlanCard.test.tsx.
import { createElement as h, type ReactElement } from 'react';
import { loose } from '../layouts/scenarioRoute';
import { scenarios } from '../scenario-types';
import { PlanCard, PlanGrid } from './PlanCard';

const card = { role: 'group', name: 'Pro' };
// The fold's trigger (closed: the web keeps the folded lines in the DOM, hidden, so the state is what is compared).
const fold = { role: 'button', name: /Show all 4 details/ };
const base = { name: 'Pro', price: { amount: '$12', per: '/month' }, specs: ['4 cores', '8 GB memory'], more: ['Snapshots', 'Aliases'] };

const planCard = scenarios('PlanCard', loose(PlanCard), {
  ignored: {
    tone: 'read: look only; each platform draws its own frame (PlanCard.term.test.tsx, PlanCard.test.tsx)',
    fill: 'look only: a plan fill is a ground colour of the web card; the terminal frame says the tone',
    presentation: 'look only: the web ticket shape (stub, notches, perforation, number) and its type; the terminal card keeps its frame and the same content in the same order',
    className: 'no CSS classes in a terminal',
  },
  unsupported: {},
  cases: [
    {
      name: 'a group named by the plan, its name a heading; the further specs start folded',
      props: base,
      steps: [],
      expect: { nodes: [{ target: card }, { target: { role: 'heading', name: 'Pro' } }, { target: { text: '4 cores' } }, { target: fold, states: { expanded: false } }] },
    },
    {
      name: 'the fold counts every spec line and opens to the rest',
      props: base,
      steps: [{ press: fold }],
      expect: { nodes: [{ target: fold, states: { expanded: true } }, { target: { text: 'Snapshots' } }, { target: { text: 'Aliases' } }] },
    },
    {
      name: 'error: the note under the error, Try again retries once, no price and no action',
      props: (s) => ({ ...base, state: 'error', note: 'The plans did not load.', onRetry: s.fn('onRetry'), action: 'Get Pro' }),
      steps: [{ press: { role: 'button', name: 'Try again' } }],
      expect: { calls: { onRetry: 1 }, nodes: [{ target: { text: 'The plans did not load.' } }, { target: { text: '$12' }, absent: true }, { target: { text: 'Get Pro' }, absent: true }] },
    },
    {
      name: 'error while a retry runs: Try again does not retry again',
      props: (s) => ({ ...base, state: 'error', note: 'The plans did not load.', onRetry: s.fn('onRetry'), retrying: true }),
      steps: [{ press: { role: 'button', name: /Try again/ }, force: true }],
      expect: { calls: { onRetry: 0 } },
    },
    {
      name: 'loading: the card is busy and shows no price, note or action',
      props: { ...base, state: 'loading', note: 'Renews on the 3rd', action: 'Get Pro' },
      steps: [],
      expect: { nodes: [{ target: card, states: { busy: true } }, { target: { text: '$12' }, absent: true }, { target: { text: 'Renews on the 3rd' }, absent: true }, { target: { text: 'Get Pro' }, absent: true }] },
    },
    {
      name: 'ready: chip, marks, price and its period, lead, rows, footnote, note and the action are all shown',
      props: { ...base, chip: 'Shared', marks: 'Yours', lead: 'For a team', rows: [{ id: 'disk', label: 'Disk', value: '60 GB' }], footnote: 'Kept 7 days', note: 'Renews on the 3rd', action: 'Get Pro' },
      steps: [],
      expect: { nodes: ['Shared', 'Yours', '$12', '/month', 'For a team', 'Disk', '60 GB', 'Kept 7 days', 'Renews on the 3rd', 'Get Pro'].map((text) => ({ target: { text } })) },
    },
    {
      name: 'the line under the name, a price row in the price place and the regions are shown',
      props: {
        name: 'Pro',
        subTitle: 'A server of your own',
        rows: [{ id: 'from', label: 'From', value: '$70 a month', price: true }, { id: 'disk', label: 'Disk', value: '60 GB' }],
        regions: { label: 'Region', items: [{ id: 'par', name: 'Paris' }], note: 'More soon' },
      },
      steps: [],
      expect: { nodes: ['A server of your own', 'From', '$70 a month', 'Disk', '60 GB', 'Region', 'Paris', 'More soon'].map((text) => ({ target: { text } })) },
    },
    {
      // The offer-first order (price, billed line, ribbon, then the action or its quiet line) is a look: what each side
      // shows is the same words.
      name: 'offerFirst: the billed line, the offer ribbon and the quiet line in the action place are shown',
      props: { name: 'Pro', offerFirst: true, marks: 'Yours', price: { amount: '$10.00', per: '/month', was: '$12.00', note: '$120.00 billed yearly', offer: { label: '2 months free', amount: 'Save $24.00' } }, actionNote: 'Current plan', rows: [{ id: 'disk', label: 'Disk', value: '60 GB' }] },
      steps: [],
      // The struck list price is the offer-first card's own (web: struck; terminal: "Usually $12.00").
      expect: { nodes: [...['Yours', '$10.00', '/month', '$120.00 billed yearly', '2 months free', 'Save $24.00', 'Current plan', 'Disk', '60 GB'].map((text) => ({ target: { text } })), { target: { text: /\$12\.00$/ } }] },
    },
    {
      // A plain fact in the ribbon's place (a card with no offer beside cards with one): the same words on both sides.
      name: 'offerFirst: a plain band in the ribbon place is shown',
      props: { name: 'Large', offerFirst: true, price: { amount: '$59.00', per: '/month', note: 'Paid monthly from your wallet', band: 'Monthly only' }, actionNote: 'Current plan', rows: [{ id: 'disk', label: 'Disk', value: '320 GB' }] },
      steps: [],
      expect: { nodes: ['$59.00', 'Paid monthly from your wallet', 'Monthly only', 'Current plan'].map((text) => ({ target: { text } })) },
    },
    {
      // The reassurance in the ribbon's place: its words on both sides (the web's neutral band and check, the terminal's check).
      name: 'offerFirst: the keep line in the ribbon place is shown',
      props: { name: 'Free', offerFirst: true, price: { amount: '$0', per: '/month', note: 'Your free server: ash-3', keep: 'You keep it when you buy more.' }, actionNote: 'Free server details', rows: [{ id: 'computers', label: 'Computers', value: '3' }] },
      steps: [],
      expect: { nodes: ['$0', 'Your free server: ash-3', 'You keep it when you buy more.', 'Free server details'].map((text) => ({ target: { text } })) },
    },
    {
      // The reassurance under the action (a row with no offer ribbon): the same words on both sides, after the action's.
      name: 'offerFirst: keepUnder draws the keep line under the action',
      props: { name: 'Free', offerFirst: true, price: { amount: '$0', per: '/month', note: 'Your free server: ash-3', keep: 'You keep it when you buy more.', keepUnder: true }, actionNote: 'Free server details', rows: [{ id: 'computers', label: 'Computers', value: '3' }] },
      steps: [],
      expect: { nodes: ['$0', 'Your free server: ash-3', 'Free server details', 'You keep it when you buy more.', 'Computers'].map((text) => ({ target: { text } })) },
    },
    {
      name: 'an action note stands in the action place on the ordinary card too',
      props: { ...base, actionNote: 'Not an upgrade for atlas' },
      steps: [],
      expect: { nodes: [{ target: { text: 'Not an upgrade for atlas' } }] },
    },
  ],
});

type Html = (t: string, a: Record<string, unknown> | null, ...c: unknown[]) => ReactElement;
/** Three cards' worth of children, through each side's own HTML factory. */
const cards = (html: unknown): ReactElement[] => ['Free', 'Plus', 'Bare metal'].map((name) => (html as Html)('p', { key: name }, name));

const planGrid = scenarios('PlanGrid', loose(PlanGrid), {
  ignored: {
    '*': "HTML attributes of the web grid's own element (pages pass data-* marks only): the terminal grid has no element to carry them",
    arrangement: "look only: the web ticket columns (two tiers, a standing ticket on a whole row); the terminal grid keeps `columns`",
  },
  unsupported: {},
  cases: [
    {
      name: 'every card is shown, in fixed columns too',
      props: { columns: 3 },
      mount: (C, p, _s, html) => h(C, { ...(p as Record<string, unknown>), children: cards(html) } as never),
      covers: ['children', 'columns'],
      steps: [],
      expect: { nodes: ['Free', 'Plus', 'Bare metal'].map((text) => ({ target: { text } })) },
    },
    {
      name: 'wide: the last card keeps its place after the others',
      props: { wide: true },
      mount: (C, p, _s, html) => h(C, { ...(p as Record<string, unknown>), children: cards(html) } as never),
      covers: ['children', 'wide'],
      steps: [],
      expect: { nodes: ['Free', 'Plus', 'Bare metal'].map((text) => ({ target: { text } })) },
    },
    {
      name: 'the switch row: its start, note and end are shown with the cards',
      props: { bar: 'Buy a new server', barNote: 'n12 · Small', barEnd: 'Yearly', notice: 'Pick a server' },
      mount: (C, p, _s, html) => h(C, { ...(p as Record<string, unknown>), children: cards(html) } as never),
      covers: ['children', 'bar', 'barNote', 'barEnd', 'notice'],
      steps: [],
      expect: { nodes: ['Buy a new server', 'n12 · Small', 'Yearly', 'Pick a server', 'Free', 'Plus'].map((text) => ({ target: { text } })) },
    },
  ],
});

export default [planCard, planGrid];

// A waiting card's `unavailable` (kit/agent/GateCard.tsx: why its choices wait, the browser is offline) is a state line beside its
// buttons, as a FormFooter's `reason` is: never a hit or a gap. Planted beside it: the same sentence anywhere else (another prop of the
// card, the same prop on another component, the page's own text around the card) is still refused.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

type Hit = { rule: string; file: string; msg: string };
const A = createRequire(import.meta.url)('../../scripts/lint/anatomy.cjs') as { scan(files: Record<string, string>): { hits: Hit[] } };

const KIT: Record<string, string> = {
  'kit/index.ts': ["export * from './layouts/Section';", "export * from './agent/GateCard';", "export * from './overlays/Drawer';", "export * from './strings';"].join('\n'),
  'kit/strings.ts': 'export function useStrings(table: any) { return (k: string) => k; }',
  'kit/layouts/Section.tsx': 'export function Section(p: any) { return <section>{p.description}{p.children}</section>; }',
  'kit/agent/GateCard.tsx': 'export function GateCard(p: any) { return <div>{p.unavailable}</div>; }',
  'kit/overlays/Drawer.tsx': 'export function Drawer(p: any) { return <aside>{p.children}</aside>; }',
};
const SENTENCE = 'You are offline, so what you choose here cannot reach the Bot. '.repeat(5);

/** The explanation rules' hits of a page that draws `el`. */
function hits(el: string): string[] {
  const view = `import { Drawer, GateCard, Section, useStrings } from '@kit';\nimport strings from './strings.en.json';\nexport function View({ off, gate }: any) {\n  const t = useStrings(strings);\n  return (${el});\n}\n`;
  const out = A.scan({ ...KIT, 'pages/x/strings.en.json': JSON.stringify({ wait: SENTENCE }), 'pages/x/view.tsx': view }).hits;
  return out.filter((h) => h.file === 'pages/x/view.tsx' && h.rule.startsWith('layout.explain')).map((h) => `${h.rule} ${h.msg}`);
}

describe('the waiting card says why its choices wait', () => {
  it.each([
    ['as a prop', "<GateCard gate={gate} unavailable={off ? t('wait') : undefined} />"],
    ['in a spread', "<GateCard gate={gate} {...(off ? { unavailable: t('wait') } : {})} />"],
  ])('%s: a state line, no hit', (_how, card) => {
    expect(hits(`<Section title="Chat">${card}</Section>`)).toEqual([]);
  });

  it('the same sentence in another prop of the card is refused', () => {
    expect(hits('<Section title="Chat"><GateCard gate={gate} extra={t(\'wait\')} /></Section>').join()).toContain('authored text in the extra prop');
  });

  it('the same prop on another component is refused', () => {
    expect(hits('<Drawer overlayId="d" isOpen title="D" unavailable={t(\'wait\')} />').join()).toContain('authored text in the unavailable prop');
  });

  it('an ordinary sentence of the page beside the card still counts', () => {
    const out = hits("<Section title=\"Chat\" description={t('wait')}><GateCard gate={gate} unavailable={off ? t('wait') : undefined} /></Section>");
    expect(out.some((h) => h.startsWith('layout.explain ')), out.join('\n')).toBe(true);
  });
});

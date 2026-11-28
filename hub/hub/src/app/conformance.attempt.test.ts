// The Stop tracking question belongs to the attempt it was opened for (AGENTS.md "Attempts bind to their target").
// The kit's OutcomeBanner closes an open "Stop tracking this?" when another attempt takes the banner's place, but only
// when the page names the attempt (`attempt=`): without it the question confirms the dismiss it was opened with.
// Rule: every OutcomeBanner in pages/** and ask/** (web and terminal) that can ask the kit's question passes `attempt=`.
// A banner can ask when it takes a dismiss (`onDismiss=`, or a spread that may hold one) and either
//   - its kind may be `pending` and the page does not warn itself (`dismissWarned`: the page's own dialog asks, and
//     the page binds that dialog to its attempt), or
//   - it passes `error=` under a kind other than pending or done: facts that say pending turn the banner into a
//     pending one, and the kit then asks whatever the page said.
// A kind counts as known when it is written out: a word, a conditional of words, or a cast to words.
// A banner whose own `key` carries the hold (a member named hold or incarnation, or a hold's own id) is bound another way: another
// attempt in its place is another element, so no open question survives. It needs no `attempt=`.
// There is no baseline: a banner that can ask and names no attempt fails with its file and line. The scan reads the
// TypeScript syntax tree.
// HeldBand asks the same question under the same rule (kit/states/stopQuestion.ts): a HeldBand that takes a dismiss
// (`onDismiss=`, or a spread that may hold one) and is not written read-only (`readOnly` alone or `readOnly={true}`: no
// Stop tracking is drawn) passes `attempt=` (the hold token shown), or its own `key` carries the hold. A page's own
// component of that name takes no `onDismiss` and is not read.
// Known limits: a banner imported under another name, or drawn by a page's own wrapper component, is not followed; a
// kind held in a variable counts as "may be pending" even where the code around it rules that out (such a site names
// what it shows as its attempt); a key on an element around the banner is not read.
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..');
const ALL = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).map((f) => f.split(sep).join('/'));
const isSource = (f: string) => /\.tsx$/.test(f) && !/\.(test|spec)\.tsx$/.test(f) && /^(pages|ask)\//.test(f);
const only = process.env.HUB_CHECK_PAGE;
const inScope = (file: string): boolean => !only || file.startsWith(`pages/${only}/`);

/** The words a kind can be when the source says so itself, else null (anything, `pending` included). */
function kindWords(e: ts.Node | undefined): string[] | null {
  if (!e) return null;
  if (ts.isJsxExpression(e)) return kindWords(e.expression);
  if (ts.isStringLiteralLike(e)) return [e.text];
  if (ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e)) return kindWords(e.expression);
  if (ts.isConditionalExpression(e)) {
    const a = kindWords(e.whenTrue);
    const b = kindWords(e.whenFalse);
    return a && b ? [...a, ...b] : null;
  }
  if (ts.isAsExpression(e) || ts.isSatisfiesExpression(e)) {
    const types = ts.isUnionTypeNode(e.type) ? [...e.type.types] : [e.type];
    const words = types.map((t) => (ts.isLiteralTypeNode(t) && ts.isStringLiteralLike(t.literal) ? t.literal.text : null));
    return words.every((w): w is string => w !== null) ? words : kindWords(e.expression);
  }
  return null;
}

interface Site { line: number; asks: boolean; named: boolean }
/** The names an object written in place gives (`{ onCheck, checking: x }`, a conditional of such, in parentheses),
 *  else null: the spread may hold anything. */
function spreadNames(e: ts.Expression): string[] | null {
  if (ts.isParenthesizedExpression(e)) return spreadNames(e.expression);
  if (ts.isConditionalExpression(e)) {
    const a = spreadNames(e.whenTrue);
    const b = spreadNames(e.whenFalse);
    return a && b ? [...a, ...b] : null;
  }
  if (!ts.isObjectLiteralExpression(e)) return null;
  const out: string[] = [];
  for (const p of e.properties) {
    if (!(ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) || !(ts.isIdentifier(p.name) || ts.isStringLiteralLike(p.name))) return null;
    out.push(p.name.text);
  }
  return out;
}
/** A key that carries the hold: it reads a member named hold or incarnation, or the id of a hold (`key={row.hold}`,
 *  `key={held.id}`).
 *  Another attempt in the banner's place is then another element: React mounts a new banner, with no question open. */
function keyCarriesHold(e: ts.Node | undefined): boolean {
  let found = false;
  const visit = (n: ts.Node): void => {
    if (ts.isPropertyAccessExpression(n)) {
      if (/^(hold|incarnation)$/.test(n.name.text)) found = true;
      // `.id` is the hold's only when it is read from the hold itself (`held.id`, `pend.hold.id`, `heldNow.id`): a
      // computer's or a row's id (`r.target.id`) names the place, and another hold there keeps the element.
      const from = ts.isIdentifier(n.expression) ? n.expression.text : ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : '';
      if (n.name.text === 'id' && /hold|held|attempt/i.test(from)) found = true;
    }
    n.forEachChild(visit);
  };
  if (e) visit(e);
  return found;
}
/** Every HeldBand tag of one source text. */
function bandSites(text: string, file = 'x.tsx'): Site[] {
  if (!text.includes('HeldBand')) return [];
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: Site[] = [];
  const visit = (n: ts.Node): void => {
    if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && /(^|\.)HeldBand$/.test(n.tagName.getText(sf))) {
      const has = new Set<string>();
      let keyed = false;
      let never = false;
      for (const a of n.attributes.properties) {
        if (ts.isJsxSpreadAttribute(a)) {
          for (const name of spreadNames(a.expression) ?? ['onDismiss']) has.add(name);
          continue;
        }
        const name = a.name.getText(sf);
        has.add(name);
        if (name === 'key') keyed = keyCarriesHold(a.initializer);
        // Written read-only: the band draws no Stop tracking at all.
        if (name === 'readOnly') never = !a.initializer || (ts.isJsxExpression(a.initializer) && a.initializer.expression?.kind === ts.SyntaxKind.TrueKeyword);
      }
      out.push({ line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1, asks: has.has('onDismiss') && !never && !keyed, named: has.has('attempt') });
    }
    n.forEachChild(visit);
  };
  visit(sf);
  return out;
}
const unnamedBands = (text: string, file?: string): number[] => bandSites(text, file).filter((s) => s.asks && !s.named).map((s) => s.line);
/** Every OutcomeBanner tag of one source text. */
function bannerSites(text: string, file = 'x.tsx'): Site[] {
  if (!text.includes('OutcomeBanner')) return [];
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: Site[] = [];
  const visit = (n: ts.Node): void => {
    if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && /(^|\.)OutcomeBanner$/.test(n.tagName.getText(sf))) {
      let words: string[] | null = null;
      const has = new Set<string>();
      let keyed = false;
      for (const a of n.attributes.properties) {
        if (ts.isJsxSpreadAttribute(a)) {
          // A spread that is not written in place may hold a dismiss and the error.
          for (const name of spreadNames(a.expression) ?? ['onDismiss', 'error']) has.add(name);
          continue;
        }
        const name = a.name.getText(sf);
        has.add(name);
        if (name === 'kind') words = kindWords(a.initializer);
        if (name === 'key') keyed = keyCarriesHold(a.initializer);
      }
      const mayPend = words === null || words.includes('pending');
      // The kit turns a banner of another kind into a pending one when its error's facts say so, and then asks its own
      // question even where the page said it warns itself.
      const mayTurn = has.has('error') && (words === null || words.some((w) => w !== 'pending' && w !== 'done'));
      const asks = has.has('onDismiss') && ((mayPend && !has.has('dismissWarned')) || mayTurn);
      out.push({ line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1, asks: asks && !keyed, named: has.has('attempt') });
    }
    n.forEachChild(visit);
  };
  visit(sf);
  return out;
}
const unnamed = (text: string, file?: string): number[] => bannerSites(text, file).filter((s) => s.asks && !s.named).map((s) => s.line);

// Files whose asking banners do not all name their attempt yet, with today's count. Counts only go down.
describe('a banner that can ask "Stop tracking this?" names its attempt', () => {
  it('every asking OutcomeBanner in pages and ask passes attempt= (or its key carries the hold)', () => {
    const wrong: string[] = [];
    for (const f of ALL.filter((x) => isSource(x) && inScope(x))) {
      const lines = unnamed(readFileSync(join(SRC, f), 'utf8'), f);
      if (lines.length) wrong.push(`${f}: ${lines.length} asking banner(s) without attempt= (lines ${lines.join(', ')}): pass the identity of the attempt shown as attempt=`);
    }
    expect(wrong).toEqual([]);
  });

  it('every HeldBand with a Stop tracking in pages and ask passes attempt= (or its key carries the hold)', () => {
    const wrong: string[] = [];
    for (const f of ALL.filter((x) => isSource(x) && inScope(x))) {
      const lines = unnamedBands(readFileSync(join(SRC, f), 'utf8'), f);
      if (lines.length) wrong.push(`${f}: ${lines.length} HeldBand(s) without attempt= (lines ${lines.join(', ')}): pass the hold token shown as attempt=`);
    }
    expect(wrong).toEqual([]);
  });

  it('the scan reads the HeldBand shapes pages use', () => {
    const one = (jsx: string) => unnamedBands(`const x = ${jsx};`).length;
    // Asks and is not named.
    expect(one('<HeldBand overlayId="a" text={t} readOnly={r.elsewhere !== null} onCheck={c} onDismiss={r.dismiss} />')).toBe(1);
    expect(one('<HeldBand overlayId="a" {...shown} />')).toBe(1);
    expect(one('<HeldBand key="take" overlayId="a" text={t} readOnly={false} onCheck={c} onDismiss={go} />')).toBe(1);
    expect(one('<Kit.HeldBand overlayId="a" text={t} readOnly={ro} onCheck={c} onDismiss={go} />')).toBe(1);
    // Named, or bound by a key that carries the hold.
    expect(one('<HeldBand overlayId="a" text={t} readOnly={ro} attempt={r.hold} onCheck={c} onDismiss={r.dismiss} />')).toBe(0);
    expect(one('<HeldBand overlayId="a" attempt={r.hold} {...shown} />')).toBe(0);
    expect(one('<HeldBand key={row.hold} overlayId="a" text={t} readOnly={ro} onCheck={c} onDismiss={go} />')).toBe(0);
    expect(one('<HeldBand key={pend.hold.id} overlayId="a" text={t} readOnly={ro} onCheck={c} onDismiss={go} />')).toBe(0);
    // A key that names the place (a computer's id), not the hold: another hold there keeps the band.
    expect(one('<HeldBand key={r.target.id} overlayId="a" text={t} readOnly={ro} onCheck={c} onDismiss={go} />')).toBe(1);
    // Never asks: written read-only, or a page's own component of the name (no dismiss).
    expect(one('<HeldBand overlayId="a" text={t} readOnly onCheck={c} onDismiss={go} />')).toBe(0);
    expect(one('<HeldBand overlayId="a" text={t} readOnly={true} onCheck={c} onDismiss={go} />')).toBe(0);
    expect(one('<HeldBand key={`held:${c.id}`} c={c} onRest={rest} />')).toBe(0);
    // Another component's prop of the same name is not the band's.
    expect(one('<OutcomeBanner kind="pending" onDismiss={go} />')).toBe(0);
  });

  it('the scan reads the shapes pages use', () => {
    const one = (jsx: string) => unnamed(`const x = ${jsx};`).length;
    // Asks and is not named.
    expect(one('<OutcomeBanner kind="pending" onDismiss={go} />')).toBe(1);
    expect(one("<OutcomeBanner kind={'pending'} onCheck={c} onDismiss={go} />")).toBe(1);
    expect(one('<OutcomeBanner kind={res.outcome} error={res} onDismiss={go} />')).toBe(1);
    expect(one('<OutcomeBanner kind="pending" {...(stuck ? { onDismiss } : {})} />')).toBe(1);
    expect(one("<OutcomeBanner kind={a ? 'pending' : 'failed'} onDismiss={go} />")).toBe(1);
    expect(one('<Kit.OutcomeBanner kind="pending" onDismiss={go}>text</Kit.OutcomeBanner>')).toBe(1);
    // Named.
    expect(one('<OutcomeBanner kind="pending" attempt={held.id} onDismiss={go} />')).toBe(0);
    expect(one('<OutcomeBanner kind={res.outcome} attempt={res} onDismiss={go} />')).toBe(0);
    // Never asks: no dismiss, or a kind that is never pending.
    expect(one('<OutcomeBanner kind="pending" onCheck={c} />')).toBe(0);
    expect(one('<OutcomeBanner kind="failed" body={words} onDismiss={go} />')).toBe(0);
    expect(one("<OutcomeBanner kind={a ? 'stale' : 'not_sent'} onDismiss={go} />")).toBe(0);
    expect(one("<OutcomeBanner kind={res.outcome as 'failed' | 'not_sent' | 'stale'} onDismiss={go} />")).toBe(0);
    expect(one('<OutcomeBanner kind="done" error={e} onDismiss={go} />')).toBe(0);
    expect(one('<OutcomeBanner kind="pending" {...(unread ? {} : { onCheck: c, checking })} />')).toBe(0);
    // The page warns itself (dismissWarned): the kit asks nothing while the banner stays pending.
    expect(one('<OutcomeBanner kind="pending" onDismiss={ask} dismissWarned />')).toBe(0);
    // A key that carries the hold: another attempt is another banner.
    expect(one('<OutcomeBanner key={row.hold} kind="pending" onDismiss={go} />')).toBe(0);
    expect(one('<OutcomeBanner key="pause" kind="pending" onDismiss={go} />')).toBe(1);
    expect(one('<OutcomeBanner key={heldNow.id} kind="pending" onDismiss={go} />')).toBe(0);
    expect(one('<OutcomeBanner key={row.id} kind="pending" onDismiss={go} />')).toBe(1);
    // An error whose facts say pending turns a banner of another kind into a pending one, which asks.
    expect(one('<OutcomeBanner kind="failed" error={e} onDismiss={go} />')).toBe(1);
    expect(one('<OutcomeBanner kind="failed" error={e} onDismiss={ask} dismissWarned />')).toBe(1);
    expect(one('<OutcomeBanner kind="failed" error={e} attempt={e} onDismiss={go} />')).toBe(0);
    expect(one('<OutcomeBanner kind="pending" {...rest} />')).toBe(1);
    // Another component's prop of the same name is not the banner's.
    expect(one('<EditDrawer attempt={a} onDismiss={go} />')).toBe(0);
  });
});

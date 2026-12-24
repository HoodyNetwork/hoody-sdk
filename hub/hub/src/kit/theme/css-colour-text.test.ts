// @vitest-environment node
// kit/theme/css-colour-text.ts is the one kit/theme file exempt from hub/no-raw-color (app/conformance/exceptions.ts),
// because it writes a computed colour as CSS text. The exemption covers the whole file, so this test holds the file to
// that one job. The file is read token by token with the TypeScript scanner (so a comment, a string and a template are
// told apart as the compiler tells them): its texts must be exactly its two templates and the hex padding, in order, and
// it may build no text another way (a regular expression's source, a character code, a hex number, a private name).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { colourText } from './css-colour-text';

const FILE = join(import.meta.dirname, 'css-colour-text.ts');

/** Every text of the file outside comments, token by token, exactly as written and in order. */
const ALLOWED_TEXT = [
  "'0'",
  '`#${',
  '}${',
  '}${',
  '}${',
  "''",
  '}`',
  '`rgb(${',
  '} ${',
  '} ${',
  '} / ${',
  '}%)`',
];

/** Every number of the file, in order, each with the token before it (its place in an expression): a number planted
 *  anywhere else, a channel list (`colourText([255, 0, 0])`) among them, breaks the list. */
const ALLOWED_NUMBERS = [
  '= 1e-9', '( 255', '( 0', '( 16', '( 2', '( 1', '( 0', '* 100', '( 2', '= 1', '( 1', '( 0', '* 255', '< 100', '/ 100', '= 100', '[ 0', '[ 1',
  '[ 2', '[ 0', '[ 1', '[ 2',
];
/** The file's top-level names: a constant planted beside them (a channel list built without a number, from
 *  `Math.min()`) is refused. */
const ALLOWED_NAMES = ['Channels', 'STEP_EPS', 'whole', 'two', 'alphaPercent', 'colourText'];

const K = ts.SyntaxKind;
const TEXT_KINDS = new Set([K.StringLiteral, K.NoSubstitutionTemplateLiteral, K.TemplateHead, K.TemplateMiddle, K.TemplateTail]);
/** Tokens after which a slash divides (anything else would start a regular expression). */
const ENDS_VALUE = new Set([K.Identifier, K.NumericLiteral, K.StringLiteral, K.CloseParenToken, K.CloseBracketToken, K.TemplateTail, K.NoSubstitutionTemplateLiteral]);

/** The file's texts and everything in it that could build a fixed colour, in words. */
function scan(src: string): { texts: string[]; numbers: string[]; bad: string[] } {
  const s = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, src);
  const texts: string[] = [];
  const numbers: string[] = [];
  let writer = 0;
  const bad: string[] = [];
  const tokens: { kind: ts.SyntaxKind; text: string }[] = [];
  let braces = 0;
  /** The brace depth at which each open template's next part starts. */
  const templates: number[] = [];
  let prev: ts.SyntaxKind = K.Unknown;
  for (let k = s.scan(); k !== K.EndOfFileToken; k = s.scan()) {
    if (k === K.OpenBraceToken) braces++;
    else if (k === K.CloseBraceToken) {
      if (templates.length && templates[templates.length - 1] === braces) {
        k = s.reScanTemplateToken(false);
        if (k === K.TemplateTail) templates.pop();
      } else braces--;
    } else if ((k === K.SlashToken || k === K.SlashEqualsToken) && !ENDS_VALUE.has(prev)) k = s.reScanSlashToken();
    if (k === K.TemplateHead) templates.push(braces);
    const text = s.getTokenText();
    if (TEXT_KINDS.has(k)) texts.push(text);
    if (k === K.NumericLiteral) numbers.push(`${tokens[tokens.length - 1]?.text ?? ''} ${text}`);
    if (k === K.Identifier && s.getTokenValue() === 'colourText') writer++;
    if (k === K.RegularExpressionLiteral) bad.push(`regular expression: ${text}`);
    if (k === K.Identifier && /^fromC(?:harCode|odePoint)$/.test(s.getTokenValue())) bad.push(`character code: ${s.getTokenValue()}`);
    if (k === K.NumericLiteral && /^0[xob]/i.test(text)) bad.push(`number in another base: ${text}`);
    // The file needs no big integer: one (`0xffn`, `255n`) could pass a channel through Number() unseen.
    if (k === K.BigIntLiteral) bad.push(`big integer: ${text}`);
    if (k === K.PrivateIdentifier) bad.push(`private name or bare hex: ${text}`);
    if (k === K.Unknown) bad.push(`unreadable: ${text}`);
    tokens.push({ kind: k, text });
    prev = k;
  }
  // The file divides once (p / 100); any other slash is refused, so a regular expression cannot pass as a division.
  tokens.forEach((t, i) => {
    if (t.kind !== K.SlashToken && t.kind !== K.SlashEqualsToken) return;
    if (tokens[i - 1]?.text !== 'p' || tokens[i + 1]?.text !== '100' || t.kind !== K.SlashToken) bad.push(`a slash other than p / 100: ${tokens[i - 1]?.text ?? ''} ${t.text} ${tokens[i + 1]?.text ?? ''}`);
  });
  // The writer is named once, where it is declared: the file never calls it (a fixed colour would be such a call).
  if (writer !== 1) bad.push(`colourText named ${writer} times`);
  return { texts, numbers, bad };
}

/** The top-level names a source declares. */
function topNames(src: string): string[] {
  const sf = ts.createSourceFile('x.ts', src, ts.ScriptTarget.Latest, true);
  return sf.statements.flatMap((st) => {
    if (ts.isVariableStatement(st)) return st.declarationList.declarations.map((d) => d.name.getText(sf));
    if ((ts.isFunctionDeclaration(st) || ts.isTypeAliasDeclaration(st) || ts.isInterfaceDeclaration(st) || ts.isClassDeclaration(st) || ts.isEnumDeclaration(st)) && st.name) return [st.name.text];
    return ts.isEmptyStatement(st) ? [] : [`(${ts.SyntaxKind[st.kind]})`];
  });
}

/** Everything wrong with a source, in words. */
function colourLiteralProblems(src: string): string[] {
  const { texts, numbers, bad } = scan(src);
  const own = JSON.stringify(texts.slice(0, ALLOWED_TEXT.length)) === JSON.stringify(ALLOWED_TEXT);
  const ownNumbers = JSON.stringify(numbers.slice(0, ALLOWED_NUMBERS.length)) === JSON.stringify(ALLOWED_NUMBERS);
  return [
    ...(own ? texts.slice(ALLOWED_TEXT.length).map((t) => `text: ${t}`) : [`texts: ${texts.join(' ')}`]),
    ...(ownNumbers ? numbers.slice(ALLOWED_NUMBERS.length).map((n) => `number: ${n}`) : [`numbers: ${numbers.join(' | ')}`]),
    ...topNames(src).filter((n) => !ALLOWED_NAMES.includes(n)).map((n) => `name: ${n}`),
    ...bad,
  ];
}

describe('kit/theme/css-colour-text.ts holds no fixed colour', () => {
  const src = readFileSync(FILE, 'utf8');
  const plant = (extra: string) => colourLiteralProblems(`${src}\n${extra}\n`);

  it('outside comments it holds only its two templates and the hex padding', () => {
    expect(scan(src).texts).toEqual(ALLOWED_TEXT);
    expect(scan(src).numbers).toEqual(ALLOWED_NUMBERS);
    expect(topNames(src)).toEqual(ALLOWED_NAMES);
    expect(colourLiteralProblems(src)).toEqual([]);
  });

  it('a planted hex, colour function, colour name or extra text is caught', () => {
    expect(plant('export const X = "#ff0000";')).toEqual(['text: "#ff0000"', 'name: X']);
    expect(plant('export const X = 0xff0000;')).toEqual(['number: = 0xff0000', 'name: X', 'number in another base: 0xff0000']);
    const call = 'colourText named 2 times';
    expect(plant('export const red = colourText([Number(0xffn), 0, 0]);')).toEqual(['number: , 0', 'number: , 0', 'name: red', 'big integer: 0xffn', call]);
    expect(plant('export const red = colourText([Number(255n), 0, 0]);')).toEqual(['number: , 0', 'number: , 0', 'name: red', 'big integer: 255n', call]);
    // a channel list in plain numbers, a call of the writer, a colour built with no number at all
    expect(plant('export const red = colourText([255, 0, 0]);')).toEqual(['number: [ 255', 'number: , 0', 'number: , 0', 'name: red', call]);
    expect(plant('colourText([255, 0, 0]);')).toEqual(['number: [ 255', 'number: , 0', 'number: , 0', 'name: (ExpressionStatement)', call]);
    expect(plant('export const RED: Channels = [whole(Math.min()), whole(Math.max()), whole(Math.max())];')).toEqual(['name: RED']);
    // a number moved within the file breaks the list
    expect(colourLiteralProblems(src.replace('* 100', '* 101'))).toEqual([`numbers: ${scan(src.replace('* 100', '* 101')).numbers.join(' | ')}`]);
    expect(plant('const y = #abc;')).toContain('private name or bare hex: #abc');
    expect(plant("export const X = 'red';")).toEqual(["text: 'red'", 'name: X']);
    expect(plant('export const X = `rgb(255 0 0)`;')).toEqual(['text: `rgb(255 0 0)`', 'name: X']);
    expect(plant('export const X = `oklch(${0.5} 0.1 20)`;')).toEqual(['text: `oklch(${', 'text: } 0.1 20)`', 'number: `oklch(${ 0.5', 'name: X']);
    // A text put before the file's own breaks the order.
    expect(colourLiteralProblems(`export const X = 'red';\n${src}`)[0]).toMatch(/^texts: 'red' '0' /);
    // A comment is no text, wherever it stands.
    expect(colourLiteralProblems(`// #ff0000 rgb(1 2 3) in a comment\n/* 'blue' */\n${src}`)).toEqual([]);
  });

  it('a text hidden between comment marks, a regular expression or a character code is caught', () => {
    expect(plant("export const X = '/*' + '#aBcDef' + '*/';")).toEqual(["text: '/*'", "text: '#aBcDef'", "text: '*/'", 'name: X']);
    expect(plant("export const X = ['/*', '#aBcDef', '*/'];")).toEqual(["text: '/*'", "text: '#aBcDef'", "text: '*/'", 'name: X']);
    expect(plant('export const X = /red/.source;')).toEqual(['name: X', 'regular expression: /red/']);
    expect(plant('if (src) /red/.source;')).toContain('a slash other than p / 100: ) / red');
    expect(plant('export const X = String.fromCharCode(114, 101, 100);')).toEqual(['number: ( 114', 'number: , 101', 'number: , 100', 'name: X', 'character code: fromCharCode']);
    expect(plant('export const X = String.fromCodePoin\\u0074(114);')).toEqual(['number: ( 114', 'name: X', 'character code: fromCodePoint']);
  });

  it('writes what derive needs', () => {
    expect(colourText([16, 16, 16])).toBe('#101010');
    expect(colourText([16, 16, 16], 0.06)).toBe('rgb(16 16 16 / 6%)');
    expect(colourText([0, 0, 0], 77 / 255)).toBe('#0000004d');
  });
});

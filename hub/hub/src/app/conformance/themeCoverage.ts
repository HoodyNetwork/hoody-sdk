// What a look's tokens cannot reach: sizes, type and corners written as literals where the lint rules do not already
// require a token. Colours, spacing, radius lengths, z-index, and kit and shell type, motion and shadows are held by
// stylelint and ESLint (stylelint.config.mjs, scripts/lint/); these kinds are not, so a theme that restyles the Hub
// leaves them as drawn. The counts per file are a ratchet (conformance/themecoverage.allow.json): a file may not gain
// one and no new file may join; a file wired to tokens lowers its row. Test-only.
import ts from 'typescript';

/** A length written out: a number with px, rem or em, not part of a name. */
const LEN = String.raw`(?<![\w-])\d*\.?\d+(?:px|rem|em)\b`;
/** A line width written out: a number (with an exponent too: 1e0px) with any length unit in any case (1px, 1PX, 1pt,
 *  0.5mm, 1rch, 1vw, 1dvh, 1cqw), or a width keyword (thin, medium, thick). */
const LINE_WIDTH = String.raw`(?:(?<![\w-])\d*\.?\d+(?:e[+-]?\d+)?(?:px|cm|mm|q|in|pc|pt|r?em|r?ex|r?cap|r?ch|r?ic|r?lh|(?:[sld]?v|cq)(?:w|h|i|b|min|max))\b|(?<![\w-])(?:thin|medium|thick)(?![\w-]))`;

/** The kinds counted, each with the files it reads and the pattern of one hit. */
export const COVERAGE_KINDS = {
  /** A font size written as a length in a stylesheet, alone or in the `font` shorthand (kit and shell font-size is not
   *  held by a lint rule). */
  'css.font-size': { files: /\.css$/, re: new RegExp(String.raw`(?:^|[;{\s])font(?:-size)?\s*:\s*[^;{}]*?${LEN}`, 'g') },
  /** A raw font weight or line height in a page or standalone stylesheet (kit and shell ones are held by stylelint). */
  'css.page-type': { files: /^(?:pages|standalone)\/.*\.css$/, re: /(?:^|[;{\s])(?:font-weight\s*:\s*(?:\d+|bold|bolder|lighter)\b|line-height\s*:\s*(?!1\s*[;}]|normal|inherit|var\()[\d.]+)/g },
  /** A square corner written as 0: a theme's corner radius never reaches it. */
  'css.radius-zero': { files: /\.css$/, re: /(?:^|[;{\s])border(?:-[a-z]+)*-radius\s*:\s*0(?:px)?\s*(?=[;}!])/g },
  /** A clip-path polygon with a length in it: the cut corner of a frame, drawn at a fixed size. */
  'css.polygon': { files: /\.css$/, re: new RegExp(String.raw`polygon\((?:[^)]|\((?:[^()]|\([^()]*\))*\))*?${LEN}`, 'g') },
  /** A stroke width written as a number in a stylesheet. */
  'css.stroke-width': { files: /\.css$/, re: /(?:^|[;{\s])stroke-width\s*:\s*\d*\.?\d+/g },
  /** A border or outline width written as a length, alone or in the shorthand: a theme's line weight never reaches it. */
  'css.border-width': {
    files: /\.css$/,
    re: new RegExp(String.raw`(?:^|[;{\s])(?:border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-width)?|outline(?:-width)?)\s*:\s*[^;{}]*?${LEN}`, 'g'),
  },
} as const;
/** The wider pattern the second reading (ownHits) counts a kind with: a border or outline width written as a length in
 *  any unit and any case, or as a width keyword. */
const OWN_CSS: Partial<Record<keyof typeof COVERAGE_KINDS, RegExp>> = {
  'css.border-width': new RegExp(String.raw`(?:^|[;{\s])(?:border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-width)?|outline(?:-width)?)\s*:\s*[^;{}]*?${LINE_WIDTH}`, 'gi'),
};
/** The kinds read from script (parsed with TypeScript, so a comment or JSX text never counts). */
export const SCRIPT_KINDS = {
  /** An SVG stroke width or font size written as a literal in a component, quoted either way, with or without px. */
  'tsx.svg-size': 'a strokeWidth or fontSize attribute given a number or a numeric string',
  /** A px length inside a string or template in script: a canvas font, an inline style, a size handed to a layout. */
  'ts.px-string': 'a string or template text holding a px length',
  /** A number written into an inline style (React draws it in px, or as a weight or line height): `style={{ width: 12 }}`. */
  'tsx.style-number': 'a non-zero number literal given to a sized property of a style attribute',
} as const;
export type CoverageKind = keyof typeof COVERAGE_KINDS | keyof typeof SCRIPT_KINDS;

/** Files the gate reads: hub/src sources, never tests, scenarios, type declarations, the kit gallery, or the token files
 *  themselves (a look writes its values there). */
export function coverageScanned(file: string): boolean {
  if (/\.(?:test|spec)\.[cm]?[jt]sx?$|\.scenario\.tsx?$|\.d\.ts$|(?:^|\/)gallery\//.test(file)) return false;
  if (/^kit\/(?:tokens\.css|looks\.after\.css|themes\/)/.test(file)) return false;
  return /\.(?:css|tsx?)$/.test(file);
}

const PX_IN_TEXT = /(?<![\w-])\d*\.?\d+px\b/;
const NUMERIC = /^\d*\.?\d+(?:px)?$/;
/** Style properties React draws a bare number for without a unit, none of them a size or type. */
const UNITLESS = /^(?:opacity|zIndex|flex|flexGrow|flexShrink|order|gridRow\w*|gridColumn\w*|scale|aspectRatio|animationIterationCount|columnCount)$/;
/** The operators whose value is one of their operands: a fallback. */
const FALLBACK: ReadonlySet<ts.SyntaxKind> = new Set([ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken]);
const isText = (n: ts.Node): n is ts.StringLiteral | ts.NoSubstitutionTemplateLiteral | ts.TemplateLiteralLikeNode =>
  ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n);

/** A lookup (`widths[1]`, `sizes.lg`): its index is code, never a size. */
const isLookup = (n: ts.Node) => ts.isElementAccessExpression(n) || ts.isPropertyAccessExpression(n);

/** Each kind's hits in one file's text: the more of two readings per kind, the first one (liveCoverageHits) and a
 *  second, wider one (ownHits), so no way of writing a size counts less than the first reading counts it. The table's
 *  ratchet also holds the first reading on its own (app/conformance.themecoverage.test.ts). */
export function coverageHits(file: string, text: string): Partial<Record<CoverageKind, number>> {
  const out = liveCoverageHits(file, text);
  for (const [kind, n] of Object.entries(ownHits(file, text)) as Array<[CoverageKind, number]>) if (n > (out[kind] ?? 0)) out[kind] = n;
  return out;
}

/** The first reading: stylesheets with their comments dropped, script through its syntax tree. */
export function liveCoverageHits(file: string, text: string): Partial<Record<CoverageKind, number>> {
  const out: Partial<Record<CoverageKind, number>> = {};
  const add = (kind: CoverageKind, n: number) => {
    if (n) out[kind] = (out[kind] ?? 0) + n;
  };
  if (file.endsWith('.css')) {
    const body = text.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [kind, { files, re }] of Object.entries(COVERAGE_KINDS) as Array<[keyof typeof COVERAGE_KINDS, (typeof COVERAGE_KINDS)[keyof typeof COVERAGE_KINDS]]>)
      if (files.test(file)) add(kind, body.match(re)?.length ?? 0);
    return out;
  }
  const tsx = file.endsWith('.tsx');
  const sf = ts.createSourceFile(tsx ? 'x.tsx' : 'x.ts', text, ts.ScriptTarget.Latest, true, tsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  let svg = 0;
  let px = 0;
  let style = 0;
  /** Every literal the attribute can take, through a condition or a fallback: each numeric one is an SVG size. */
  const attr = (n: ts.Node) => {
    if (ts.isNumericLiteral(n) || ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && NUMERIC.test(n.text))) svg++;
    else if (isText(n) && PX_IN_TEXT.test(n.text)) px++;
    else ts.forEachChild(n, attr);
  };
  /** A style property's value: each non-zero number it can take (through a condition or a fallback: `a ? b : 24`,
   *  `a ?? 24`, `a || 24`). Arithmetic, a call or a function inside it is code, not a value: it is walked as any script.
   *  So are a condition's test (`(a || 2) ? x : y`) and the index of an element read (`sizes[1]`): they pick a value,
   *  they are not one. */
  const styleNumbers = (n: ts.Node): void => {
    if (ts.isBinaryExpression(n) && FALLBACK.has(n.operatorToken.kind)) {
      styleNumbers(n.left);
      return styleNumbers(n.right);
    }
    if (ts.isConditionalExpression(n)) {
      walk(n.condition);
      styleNumbers(n.whenTrue);
      return styleNumbers(n.whenFalse);
    }
    if (ts.isElementAccessExpression(n)) {
      styleNumbers(n.expression);
      return walk(n.argumentExpression);
    }
    if (ts.isBinaryExpression(n) || ts.isCallExpression(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n)) return walk(n);
    if (ts.isNumericLiteral(n)) {
      if (Number(n.text) !== 0) style++;
      return;
    }
    if (isText(n) && PX_IN_TEXT.test(n.text)) px++;
    ts.forEachChild(n, styleNumbers);
  };
  const walk = (n: ts.Node): void => {
    if (ts.isJsxAttribute(n) && /^(?:strokeWidth|fontSize)$/.test(n.name.getText())) {
      if (n.initializer) attr(n.initializer);
      return;
    }
    if (ts.isJsxAttribute(n) && n.name.getText() === 'style' && n.initializer && ts.isJsxExpression(n.initializer) && n.initializer.expression && ts.isObjectLiteralExpression(n.initializer.expression)) {
      for (const p of n.initializer.expression.properties) {
        if (ts.isPropertyAssignment(p) && !UNITLESS.test(p.name.getText().replace(/['"]/g, ''))) styleNumbers(p.initializer);
        else walk(p);
      }
      return;
    }
    if (isText(n) && PX_IN_TEXT.test(n.text)) px++;
    ts.forEachChild(n, walk);
  };
  walk(sf);
  if (tsx) add('tsx.svg-size', svg);
  add('ts.px-string', px);
  if (tsx) add('tsx.style-number', style);
  return out;
}

/** The second reading (see coverageHits): a border width in any unit or as a keyword (OWN_CSS); in script, every value a
 *  size can take through a condition, a fallback, a guard, a type assertion, a `!` or parentheses, and an object
 *  spread into a style, while a lookup's index and a condition's test are code. */
function ownHits(file: string, text: string): Partial<Record<CoverageKind, number>> {
  const out: Partial<Record<CoverageKind, number>> = {};
  const add = (kind: CoverageKind, n: number) => {
    if (n) out[kind] = (out[kind] ?? 0) + n;
  };
  if (file.endsWith('.css')) {
    const body = text.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [kind, { files, re }] of Object.entries(COVERAGE_KINDS) as Array<[keyof typeof COVERAGE_KINDS, (typeof COVERAGE_KINDS)[keyof typeof COVERAGE_KINDS]]>)
      if (files.test(file)) add(kind, body.match(OWN_CSS[kind] ?? re)?.length ?? 0);
    return out;
  }
  const tsx = file.endsWith('.tsx');
  const sf = ts.createSourceFile(tsx ? 'x.tsx' : 'x.ts', text, ts.ScriptTarget.Latest, true, tsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  let svg = 0;
  let px = 0;
  let style = 0;
  /** Each value a value position can take, the rest of it walked as code: a condition's test is code and its two
   *  branches values; a fallback (`??`, `||`) has two values; a guard (`&&`) is code on its left and a value on its
   *  right; a type assertion, `satisfies`, a `!` or parentheses hold the value they wrap. `value` is called for each value,
   *  `code` for the code around them. Returns false for a node that is none of these (the caller reads it itself). */
  const through = (n: ts.Node, value: (v: ts.Node) => void, code: (c: ts.Node) => void): boolean => {
    if (ts.isConditionalExpression(n)) {
      code(n.condition);
      value(n.whenTrue);
      value(n.whenFalse);
      return true;
    }
    if (ts.isBinaryExpression(n) && FALLBACK.has(n.operatorToken.kind)) {
      value(n.left);
      value(n.right);
      return true;
    }
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      code(n.left);
      value(n.right);
      return true;
    }
    if (ts.isAsExpression(n) || ts.isSatisfiesExpression(n) || ts.isTypeAssertionExpression(n) || ts.isNonNullExpression(n) || ts.isParenthesizedExpression(n)) {
      value(n.expression);
      return true;
    }
    return false;
  };
  /** Every literal the attribute can take: each numeric one is an SVG size. */
  const attr = (n: ts.Node): void => {
    if (through(n, attr, walk)) return;
    if (isLookup(n)) return walk(n);
    if (ts.isNumericLiteral(n) || ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && NUMERIC.test(n.text))) svg++;
    else if (isText(n) && PX_IN_TEXT.test(n.text)) px++;
    else ts.forEachChild(n, attr);
  };
  /** A style property's value: each non-zero number it can take. Arithmetic, a comparison, a call, a function or a
   *  lookup inside it is code, not a value: it is walked as any script. */
  const styleNumbers = (n: ts.Node): void => {
    if (through(n, styleNumbers, walk)) return;
    if (ts.isBinaryExpression(n) || ts.isCallExpression(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n) || isLookup(n)) return walk(n);
    if (ts.isNumericLiteral(n)) {
      if (Number(n.text) !== 0) style++;
      return;
    }
    if (isText(n) && PX_IN_TEXT.test(n.text)) px++;
    ts.forEachChild(n, styleNumbers);
  };
  /** A style attribute's value: an object written there is read property by property (an object spread into it the
   *  same way), through anything `through` reads; anything else (a variable, a call) is code. */
  const styleValue = (n: ts.Node): void => {
    if (ts.isObjectLiteralExpression(n)) {
      for (const p of n.properties) {
        if (ts.isPropertyAssignment(p) && !UNITLESS.test(p.name.getText().replace(/['"]/g, ''))) styleNumbers(p.initializer);
        else if (ts.isSpreadAssignment(p)) styleValue(p.expression);
        else walk(p);
      }
      return;
    }
    if (!through(n, styleValue, walk)) walk(n);
  };
  const walk = (n: ts.Node): void => {
    if (ts.isJsxAttribute(n) && /^(?:strokeWidth|fontSize)$/.test(n.name.getText())) {
      if (n.initializer) attr(n.initializer);
      return;
    }
    if (ts.isJsxAttribute(n) && n.name.getText() === 'style' && n.initializer && ts.isJsxExpression(n.initializer) && n.initializer.expression) {
      styleValue(n.initializer.expression);
      return;
    }
    if (isText(n) && PX_IN_TEXT.test(n.text)) px++;
    ts.forEachChild(n, walk);
  };
  walk(sf);
  if (tsx) add('tsx.svg-size', svg);
  add('ts.px-string', px);
  if (tsx) add('tsx.style-number', style);
  return out;
}

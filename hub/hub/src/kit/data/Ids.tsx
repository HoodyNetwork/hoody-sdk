// References and copyable text: CopyButton, IdChip (a masked id with copy), CopyField (a value in a field with copy),
// CodeBlock (a command or config to copy) and the inline CodeLine, plus the shell reading that colours a CodeBlock.
// A full 24-hex id never shows on screen, only its masked form; copying still gives the person the whole value. A value
// that is published anyway (a DNS record: CopyField `published`) is no secret and shows whole.
import { memo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, IconButton, cx } from '../controls/Button';
import { ExtLink, holdsId, safeShown, secretShape, webAddress } from '../controls/Link';
import { BIDI } from '../controls/Link.pure';
import { SR_ONLY } from '../controls/SrOnly';
import { stripShown } from '../bidiCopy';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import { valueDir } from './latinDir';
import idStrings from './Ids.strings.en.json';
import { SHELL_START, codeLineText, maskId, shellLineTokens, shellTokens, type CodeLang, type CodePart, type ShellToken } from './Ids.pure';
export { SHELL_START, codeLineText, maskId, shellTokens } from './Ids.pure';
export type { CodeLang, CodePart, CodePlaceholder, ShellState, ShellToken } from './Ids.pure';
import s from './Ids.module.css';
import { ansiLines, ansiTokens, highlight, highlightLines, stripAnsi, type AnsiToken, type HlLang, type HlToken } from './highlight';
import { diffLines, isHlLang, tooLongForColours } from './codeLines';

/** Copy text; resolves true when the clipboard took it. The isolates an RTL page drew its Latin runs with are for the eye
 *  only (kit/bidiCopy.ts): a copied command reaches the clipboard without them. `exact`: a raw value (a secret, anything
 *  a person stored) goes byte for byte, its own directional marks included. */
export async function copyText(text: string, exact = false): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(exact ? text : stripShown(text));
    return true;
  } catch {
    return false;
  }
}

/** A copy action with a short-lived "copied" / "failed" state. `null` (nothing to copy) reads as failed. `onWritten`
 *  (optional, per press) runs once that press's clipboard write succeeded, never on a refusal. */
export function useCopy(): [state: 'idle' | 'copied' | 'failed', copy: (text: string | null, onWritten?: () => void, exact?: boolean) => void] {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number | undefined>(undefined);
  // Left while it said so: the page comes back without it.
  useEffect(() => () => { window.clearTimeout(timer.current); setState('idle'); }, []);
  // Only the latest press shows its answer: an earlier, slower clipboard write cannot overwrite it.
  const seq = useRef(0);
  const copy = useCallback((text: string | null, onWritten?: () => void, exact = false) => {
    const mine = ++seq.current;
    void (text === null ? Promise.resolve(false) : copyText(text, exact)).then((ok) => {
      if (ok) onWritten?.();
      if (mine !== seq.current) return;
      setState(ok ? 'copied' : 'failed');
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setState('idle'), 1200);
    });
  }, []);
  return [state, copy];
}

export type CopyButtonProps = {
  /** Label that identifies this control. */
  label: string;
  /** Show text beside the icon. */
  withLabel?: boolean;
  /**
   * `primary`: the view's one thing to copy (Referrals' main link) as the kit's primary Button. Its visible text is
   * `label`, always (also its name: label-in-name holds); a copy turns its chip glyph into a check for 1.2 s and the status line says
   * it. No tooltip: the label says it. `secondary`: a labelled copy that stands beside other content as the kit's secondary
   * Button (a banner's address); its visible text and name are `label`.
   */
  variant?: 'icon' | 'primary' | 'secondary';
  /** `sm` (default: the kit's small size, `--ctl-h-sm`; the touch minimum on a coarse pointer) or `md` (the regular
   *  control height). */
  size?: 'sm' | 'md';
  /** Prevent interaction while keeping the control visible. */
  isDisabled?: boolean;
  /** Extra class for the component root. */
  className?: string;
  /** The value is raw, something a person stored (a script, a note): copied byte for byte, also on an RTL page. Leave
   *  it off for text the page builds with `t()`, whose isolates the copy takes out (kit/bidiCopy.ts). */
  exact?: boolean;
} & (
  | { /** The text to copy. */ text: string; getValue?: never; secret?: never }
  | {
      /** Read at press time, so a secret never sits in the element tree; `null` = nothing to copy
       *  (shown as a failed copy, never as copied). */
      getValue: () => string | null;
      text?: never;
      /** What `getValue` gives is a secret (a held key or token): the web copies it byte for byte; the terminal asks
       *  the screen at the press, as SecretField's own Copy does, and says so when it may not copy. */
      secret?: boolean;
    }
);

/** A getValue that throws has nothing to copy: shown as a failed copy. */
function readValue(getValue: () => string | null): string | null {
  try {
    return getValue();
  } catch {
    return null;
  }
}

/**
 * A copy action's spoken answer: "copied" or "failed" once the clipboard has answered, nothing while idle. One
 * polite status line, shared by CopyButton and SecretField so a failed copy is announced the same way everywhere.
 */
export function CopyStatus({ state, done, failed }: { state: 'idle' | 'copied' | 'failed'; done?: string; failed?: string }) {
  const t = useStrings(kitStrings);
  return (
    <span className={SR_ONLY} role="status">
      {state === 'copied' ? (done ?? t('copy.done')) : state === 'failed' ? (failed ?? t('copy.failed')) : ''}
    </span>
  );
}

/** An icon button that copies; the icon turns into a check for 1.2 s (no toast). `variant="primary"`: a labelled primary Button;
 *  `variant="secondary"`: a labelled secondary Button. */
export function CopyButton({ text, getValue, secret, exact, label, withLabel, variant = 'icon', size = 'sm', isDisabled, className }: CopyButtonProps) {
  const [state, copy] = useCopy();
  // A secret, or a value the caller marks raw: copied byte for byte.
  const press = () => copy(getValue ? readValue(getValue) : (text ?? ''), undefined, secret === true || exact === true);
  if (variant === 'primary')
    return (
      <>
        <Button variant="primary" className={className} chipIcon={state === 'copied' ? 'check' : 'copy'} isDisabled={isDisabled} onPress={press}>
          {label}
        </Button>
        <CopyStatus state={state} />
      </>
    );
  // The kit's ghost buttons. The name and the tooltip stay `label`; the check icon and CopyStatus (a polite status
  // line) carry "copied" or "failed".
  const icon = state === 'copied' ? 'check' : 'copy';
  return (
    <>
      {withLabel || variant === 'secondary' ? (
        // aria-label equals the shown label: a caller finds its copy by it (keys MintPanels' `c` key).
        <Button {...(variant === 'secondary' ? { variant: 'secondary' as const, chip: false } : { variant: 'ghost' as const })} size={size} icon={icon} className={className} isDisabled={isDisabled} onPress={press} aria-label={label}>
          {label}
        </Button>
      ) : (
        <IconButton icon={icon} size={size} label={label} className={className} isDisabled={isDisabled} onPress={press} />
      )}
      <CopyStatus state={state} />
    </>
  );
}

export interface IdChipProps {
  /** The full id; it is shown masked and copied whole. */
  id: string;
  /** A short label before the id ("Box"). */
  label?: string;
  /** No copy button (inside a row that is itself pressable). */
  noCopy?: boolean;
  /** Extra class for the component root. */
  className?: string;
}

/** A full id as a small inline chip: shown masked (its first 4 and last 4 characters), copied whole. Use CopyField
 * instead when a value that is not an id shows in a field-sized box, CodeLine for one typed value inside a sentence,
 * CodeBlock for a command or config on its own lines. */
export function IdChip({ id, label, noCopy, className }: IdChipProps) {
  const t = useStrings(kitStrings);
  return (
    <span className={cx(s.chip, className)}>
      {label && <span className={s.chipLabel}>{label}</span>}
      <span className={s.chipId} translate="no">
        {maskId(id)}
      </span>
      {!noCopy && <CopyButton text={id} label={t('id.copy')} className={s.chipCopy} />}
    </span>
  );
}

export interface CopyFieldProps {
  /** Label that identifies this control. */
  label?: string;
  /** The value to show and copy. Never pass a secret here: use SecretField. */
  value: string;
  /** Show it masked like an id. */
  masked?: boolean;
  /**
   * Show a web address as plain text, not a link: an address to copy that is not a page (an API base), or a row whose own
   * Open button is its one link. A secret address keeps its masked button: plain never shows one.
   */
  plain?: boolean;
  /**
   * The value is published for everybody to read (a DNS record's name or value): shown whole, on as many lines as it
   * needs, also where it holds 24 hex digits, which are the mask's sign of an id. Only for a value that is public by nature, never to get a masked one
   * shown; a web address that holds an id keeps its masked button.
   */
  published?: boolean;
  /**
   * The Copy button's name (from strings, e.g. "Copy the sign-up link"): it tells apart several fields in one list, where
   * each button would otherwise be named only "Copy". It is also the button's tooltip.
   */
  copyName?: string;
  /** No Copy inside the box: the page puts the field's one copy action beside it (a primary CopyButton). */
  noCopy?: boolean;
  /** Supporting text for the label. */
  description?: ReactNode;
  /** `ticket`: the value as fine print on a ticket (a wallet's link under its code): no field box, a hairline above it,
   *  the address whole and wrapping. */
  appearance?: 'ticket';
  /** A masked address shows its host before the bullets (ExtLink showHost), where the reader must see where it goes. */
  showHost?: boolean;
  /** Extra class for the component root. */
  className?: string;
}

/** One labelled value to copy (an address, a link, a code) in a field-sized box, on one line with its Copy button.
 * Use IdChip instead for an id inline in a row, CodeBlock when the value is a command or config with lines,
 * SecretField when it is a secret. */
export function CopyField({ label, value, masked, plain, published, copyName, noCopy, description, appearance, showHost, className }: CopyFieldProps) {
  const t = useStrings(kitStrings);
  // A secret address is the masked ExtLink button even under plain (secretShape: an id in the written authority,
  // userinfo included, or the parsed host; holdsId: a 24-hex run anywhere in the text, as written or decoded, read past
  // invisible characters). Any other value shows through safeShown: one that holds an id, as an address the parser
  // refuses or as plain text, shows as the mask, whole; copying still gives it whole. A published value shows as it is.
  const link = webAddress(value) !== '' && (!plain || secretShape(value) || holdsId(value));
  return (
    <div className={cx(s.field, appearance === 'ticket' && s.fieldTicket, className)}>
      {label && <span className={s.fieldLabel}>{label}</span>}
      <div className={s.fieldBox}>
        <span className={cx(s.fieldValue, published && s.fieldWhole)} dir={valueDir(value)} translate="no">
          {masked ? maskId(value) : link ? <ExtLink url={value} look="nav" {...(showHost ? { showHost: true } : {})} /> : published ? value.replace(BIDI, '') : safeShown(value)}
        </span>
        {!noCopy && <CopyButton text={value} label={copyName || t('action.copy')} />}
      </div>
      {description && <span className={s.fieldDesc}>{description}</span>}
    </div>
  );
}

/**
 * A CodeBlock line (the TYPE): one step's caption, text or placeholder parts, and what its Copy gives. Not the inline
 * component of the same name: `<CodeLine value=… />` (the VALUE, below CodeBlock) is one typed command inside a sentence.
 * The two share the name on purpose: types read this one, JSX reads the component.
 */
export interface CodeLine {
  /** A short plain-words step name above the line ("Install", "Sign in"). */
  caption?: string;
  /** The line: plain text, or text with placeholder tokens where a fact is missing. */
  code: string | readonly CodePart[];
  /**
   * What Copy and Copy all give when it differs from what is shown (the line shows a masked id,
   * Copy gives the full command). Ignored while the line holds a placeholder.
   */
  copy?: string;
  /**
   * The line's Copy button name when "Copy {caption}" would not read well, such as a caption that is itself an
   * instruction ("Copy the public key" would give "Copy Copy the public key").
   */
  copyLabel?: string;
  /**
   * This line's language when it differs from the block's: an install command above a TypeScript sample. Means what the
   * block's `lang` means, 'ansi' removing escapes from what shows and copies. Never 'plain': a plain line sits in a block
   * that says so, with its // reason.
   */
  lang?: Exclude<CodeLang, 'plain'>;
}

export interface CodeBlockProps {
  /** One command or config (copied whole). Use `lines` for a list of steps. */
  code?: string;
  /**
   * With `code`: the whole text when `code` shows only a part of it (a folded preview). Copy gives this whole text, never
   * the part shown ('ansi' copies it without escapes, as `code`).
   */
  fullText?: string;
  /** Each step has a caption and Copy. Multiple complete steps also offer Copy all. */
  lines?: readonly CodeLine[];
  /** With `lines`: Copy all gives one line, the commands joined with `&&`. For shell steps of which one asks something (a sign-in):
   *  pasted as several lines, the next ones would be typed into its question. */
  chained?: boolean;
  /** Accessible name ("Install command"); also shown in the header of a `lines` block. */
  label?: string;
  /** Visible heading for a single block, with Copy at the end. */
  header?: string;
  /** With `code`: the Copy button's name where "Copy" alone would not say which, as when several blocks stand together
   *  ("Copy the command: Connect"). Steps name theirs per line (CodeLine `copyLabel`). */
  copyLabel?: string;
  /**
   * Long lines: wrap them, breaking anywhere, or keep each on one line in a scroll region
   * (focusable, with a visible bar). A single block wraps on phones and scrolls on wider screens by default; a diff wraps everywhere. Steps wrap. Copy
   * always gives the exact text.
   */
  wrap?: boolean;
  /** Plain text with commands in it, wrapped: a line never breaks inside an option ("--notebook-id" at its hyphens) unless that
   *  word alone is wider than the line. The text and Copy stay exact. */
  wholeWords?: boolean;
  /** A `$ ` prompt before each line (shell commands); not copied. */
  prompt?: boolean;
  /**
   * 'shell' (or 'bash', 'sh') colours commands, flags and variables; the highlighter's languages (highlight.ts HL_LANGS:
   * js, html, css, python, go, diff…) colour keywords, strings, numbers, keys, comments and diff lines. Colour only: the
   * text, its reading order and Copy are the same. 'ansi' is terminal output: its SGR colours and bold show, every
   * escape and control character is removed, and Copy gives the text as shown. Required: 'plain' (no colour) is a
   * choice the caller states, with a // reason: comment (conformance.std std-codelang).
   */
  lang: CodeLang;
  /** With lang 'diff': the changed file's own language, for a diff that names no file. One that does (`+++ b/x.ts`) is read by it. */
  diffOf?: CodeLang;
  /** Why Copy is off on a line holding a placeholder ("Pick a computer first"). */
  placeholderReason?: string;
  /** A line under the block: a link to the full reference, or the one fix for the placeholders. */
  footer?: ReactNode;
  /**
   * A single block at most this tall, scrolling inside a focusable region named by `label`. `md` reads
   * `--viewer-h-md` (kit/tokens.css), the MarkdownViewer's md height. Default: as tall as its text.
   */
  maxHeight?: 'md';
  /**
   * No Copy button of its own: for a block that shows a reformatted text (SecretField `json`), where the owner's Copy
   * gives the exact stored text and this block's Copy would give the reformatted one.
   */
  noCopy?: boolean;
  /** The code is raw, something a person stored (a script, a version's diff): Copy writes it byte for byte, also on an
   *  RTL page. Leave it off for code a page builds with `t()` (CopyButton `exact`). */
  exact?: boolean;
  /** Extra class for the component root. */
  className?: string;
}

const isShell = (lang: CodeLang | undefined) => lang === 'shell' || lang === 'bash' || lang === 'sh';
const hlLang = (lang: CodeLang | undefined): HlLang | null => (isHlLang(lang) ? lang : null);
/** A command, code and a program's output read left to right in every language: on a right-to-left page a flag's dashes, a
 *  closing quote or an Arabic argument would move to the wrong end of the line. Plain text keeps the page's direction. */
const codeDir = (lang: CodeLang | undefined): 'ltr' | undefined => (isShell(lang) || lang === 'ansi' || hlLang(lang) ? 'ltr' : undefined);

// Only these get a colour, each a full-strength one. Strings, comments and operators stay plain text: a light reading
// can misjudge where a string or comment ends (a heredoc, a substitution, a quote split across lines) or where a word
// ends (`"python"2>&1` runs python2), and a dimmed or string/comment colour would hide part of a command from the
// person copying it. A misjudged colour here can only make text look like a command, flag or variable.
const SH_COLOURED = new Set<ShellToken['kind']>(['cmd', 'flag', 'var']);

/** A piece of a line as it is drawn: its text and its colour's class, none for plain text. React text in a span, never markup. */
interface Piece { text: string; cls: string | undefined }
function PieceOf({ p }: { p: Piece }) {
  return p.cls === undefined ? <>{p.text}</> : <span className={p.cls}>{p.text}</span>;
}
const shPiece = (t: ShellToken): Piece => ({ text: t.text, cls: SH_COLOURED.has(t.kind) ? s[`sh_${t.kind}`] : undefined });
const hlPiece = (t: HlToken): Piece => ({ text: t.text, cls: t.kind === 'text' || t.kind === 'punct' ? undefined : s[`hl_${t.kind}`] });
const ansiPiece = (t: AnsiToken): Piece => ({ text: t.text, cls: t.fg || t.bold ? cx(t.fg && s[`ansi_${t.fg}`], t.bold && s.ansi_bold) : undefined });

/** One piece of a coloured shell line. */
const Tok = ({ t }: { t: ShellToken }) => <PieceOf p={shPiece(t)} />;

/** A shell line's parts with colour; a placeholder stays a token and counts as a word (or as part of a value). */
function shellParts(parts: readonly CodePart[]): ReactNode[] {
  let st = SHELL_START;
  return parts.map((p, j) => {
    if (typeof p !== 'string') {
      // A word (or part of a value); an open quote, comment or plain stretch goes on past it. A `\` before it
      // escaped its first character: the rest of the line is not sure any more.
      st = { ...st, atCmd: st.assign ? st.atCmd : false, word: true, cont: false, plain: st.plain || (st.cont && !st.quote && !st.comment) };
      return <Placeholder key={j} name={p.placeholder} />;
    }
    const r = shellTokens(p, st);
    st = r.state;
    return r.tokens.map((t, k) => <Tok key={`${j}.${k}`} t={t} />);
  });
}

/** One piece of a coloured line in another language. */
const HlTok = ({ t }: { t: HlToken }) => <PieceOf p={hlPiece(t)} />;

/** One piece of terminal output. */
const AnsiTok = ({ t }: { t: AnsiToken }) => <PieceOf p={ansiPiece(t)} />;

/** A step line's parts with colour. The text is read as one, as Copy reads it, with one mark standing where each
 *  placeholder goes, then cut at those places: a placeholder inside a string has the string's colour on both sides. The
 *  mark is no letter or digit, so it joins nothing around it into a keyword or a number. */
function hlParts(parts: readonly CodePart[], lang: HlLang): ReactNode[] {
  const holes: { at: number; name: string }[] = [];
  let read = '';
  for (const p of parts) {
    if (typeof p === 'string') read += p;
    else {
      holes.push({ at: read.length, name: p.placeholder });
      read += '\u00b7';
    }
  }
  const out: ReactNode[] = [];
  let at = 0;
  let h = 0;
  highlight(read, lang).forEach((t, i) => {
    let from = 0;
    for (let hole = holes[h]; hole && hole.at < at + t.text.length; hole = holes[h]) {
      const cut = hole.at - at;
      if (cut > from) out.push(<HlTok key={`${i}.${from}`} t={{ kind: t.kind, text: t.text.slice(from, cut) }} />);
      out.push(<Placeholder key={`p${h}`} name={hole.name} />);
      from = cut + 1;
      h++;
    }
    if (from < t.text.length) out.push(<HlTok key={`${i}.${from}`} t={{ kind: t.kind, text: t.text.slice(from) }} />);
    at += t.text.length;
  });
  return out;
}

function partsOf(line: CodeLine): readonly CodePart[] {
  return typeof line.code === 'string' ? [line.code] : line.code;
}

/** A step line's parts as terminal output. Consecutive text parts are read as one text, as Copy reads them, so a
 *  sequence split across parts is never shown in part; a placeholder stays a token. */
function ansiParts(parts: readonly CodePart[]): ReactNode[] {
  const runs: CodePart[] = [];
  for (const p of parts) {
    const last = runs[runs.length - 1];
    if (typeof p === 'string' && typeof last === 'string') runs[runs.length - 1] = last + p;
    else runs.push(p);
  }
  return runs.map((p, j) => (typeof p === 'string' ? ansiTokens(p).map((t, k) => <AnsiTok key={`${j}.${k}`} t={t} />) : <Placeholder key={j} name={p.placeholder} />));
}

function Placeholder({ name }: { name: string }) {
  const t = useStrings(idStrings);
  return (
    <span className={s.placeholder} role="img" aria-label={t('code.placeholder', { name })}>
      {name}
    </span>
  );
}

/** A plain line with its hyphened words each in one piece. Only words in Latin signs: a box of its own would put a word of a
 *  right-to-left language in the wrong place. */
const wholeWordsOf = (line: string): Piece[] =>
  line.split(/(\s+)/).map((text) => ({ text, cls: /^[!-~]*-[!-~]*$/.test(text) ? s.codeWord : undefined }));

/** One trailing newline ends the last line; it is not an empty line of its own (Copy keeps it). */
const shownLines = (text: string): string[] => (text.endsWith('\n') ? text.slice(0, -1) : text).split('\n');

/** A block's lines in colour, by its language: shell, terminal output, a highlighted language, or null (plain). `shown`
 *  is the block's shown lines (escapes stripped for terminal output), `code` the raw code the ANSI colours come from. */
function colouredLines(code: string, shown: string[], lang: CodeLang): Piece[][] | null {
  const hl = hlLang(lang);
  return isShell(lang)
    ? shellLineTokens(shown).map((line) => line.map(shPiece))
    : lang === 'ansi'
      ? ansiLines(code).map((line) => line.map(ansiPiece))
      : hl
      ? highlightLines(shown.join('\n'), hl).map((line) => line.map(hlPiece))
      : null;
}

interface LineProps { text: string; pieces: readonly Piece[] | undefined; last: boolean; className: string }
const samePieces = (a: LineProps['pieces'], b: LineProps['pieces']): boolean =>
  a === b || (!!a && !!b && a.length === b.length && a.every((x, i) => x.text === b[i]!.text && x.cls === b[i]!.cls));
/** One line of a block. A block that grows is read whole again, as a later line can change what an earlier one means, but
 *  only the lines whose text or colours changed are drawn again. */
const Line = memo(function Line({ text, pieces, last, className }: LineProps) {
  return (
    <span className={className}>
      {pieces ? pieces.map((p, k) => <PieceOf key={k} p={p} />) : text}
      {!last && '\n'}
    </span>
  );
}, (a, b) => a.text === b.text && a.last === b.last && a.className === b.className && samePieces(a.pieces, b.pieces));

/** A command, config or output on its own lines in a box, with Copy; `lines` makes it captioned steps, each with its
 * own Copy and one Copy all for multiple steps. Use CodeLine for one short typed value inside a sentence or StepList row,
 * CopyField for a single labelled value that is not code, IdChip for an id. */
export function CodeBlock({ code, fullText, lines, chained, label, header, copyLabel: copyName, wrap, wholeWords, prompt, lang, diffOf, placeholderReason, footer, maxHeight, noCopy, exact, className }: CodeBlockProps) {
  const t = useStrings(kitStrings);
  const ti = useStrings(idStrings);
  // The colouring is the costly part of a block: worked out again only when its code or language changes (a reply being
  // written draws its finished blocks again on every token).
  // Terminal output is copied and shown as a person sees it: no escape or control character. The text and its lines are
  // prepared once with the colouring.
  const prepared = useMemo(() => {
    if (lines) return null;
    const text = lang === 'ansi' ? stripAnsi(code ?? '') : (code ?? '');
    const shown = shownLines(text);
    const tooLong = tooLongForColours(text, lang);
    if (tooLong) return { text, shown, tooLong, ground: undefined, coloured: null };
    const diff = lang === 'diff' ? diffLines(shown.join('\n'), diffOf) : null;
    // An added or removed line stands on its own ground: the code in it keeps the colours of its language.
    const ground = diff?.map((l) => (l.t === '+' ? s.lineIns : l.t === '-' ? s.lineDel : undefined));
    return { text, shown, tooLong, ground, coloured: diff ? diff.map((l) => l.tokens.map(hlPiece)) : colouredLines(code ?? '', shown, lang) };
  }, [lines, code, lang, diffOf]);
  if (!lines && prepared) {
    const { text, shown, tooLong, ground, coloured } = prepared;
    const copyText = fullText === undefined ? text : lang === 'ansi' ? stripAnsi(fullText) : fullText;
    // A change is read whole, line against line: its long lines wrap at every width.
    const wraps = wrap ?? (lang === 'diff' ? true : undefined);
    return (
      // data-raw: a hand copy of raw code is the browser's too, byte for byte (kit/bidiCopy.ts).
      <figure className={cx(s.code, header && s.withHeader, !header && !noCopy && s.withCopy, className)} aria-label={label} data-raw={exact ? '' : undefined}>
        {header && <div className={s.stepsHead}>
          <span className={s.stepsTitle}>{header}</span>
          {!noCopy && <CopyButton text={copyText} label={copyName ?? t('code.copy')} exact={exact} className={s.copyAll} />}
        </div>}
        <pre
          className={cx(s.pre, wraps === undefined ? s.phoneWrap : wraps && s.wrap, wraps && lang === 'diff' && s.toEdge, maxHeight === 'md' && s.maxMd)}
          dir={header ? 'ltr' : codeDir(lang)}
          translate="no"
          {...(wraps && !maxHeight ? {} : { tabIndex: 0, role: 'region', 'aria-label': label ?? header ?? ti('code.region') })}
        >
          {shown.map((line, i) => (
            <Line key={i} text={line} pieces={coloured ? (coloured[i] ?? []) : wholeWords ? wholeWordsOf(line) : undefined} last={i === shown.length - 1} className={cx(s.line, prompt && s.prompt, ground?.[i])} />
          ))}
        </pre>
        {!header && !noCopy && <CopyButton text={copyText} label={copyName ?? t('code.copy')} exact={exact} className={s.codeCopy} />}
        {(footer || tooLong) && <figcaption className={s.codeFooter}>{tooLong && <div>{ti('code.tooLarge')}</div>}{footer}</figcaption>}
      </figure>
    );
  }
  const reason = placeholderReason ?? ti('code.placeholderReason');
  const wrapSteps = wrap ?? true;
  // Here lines is set (the block above returns whenever it is not); `?? []` only narrows it for the checker.
  const steps = lines ?? [];
  const texts = steps.map((l) => {
    const x = codeLineText(l);
    return (l.lang ?? lang) === 'ansi' && x !== undefined ? stripAnsi(x) : x;
  });
  const all = texts.every((x) => x !== undefined) ? texts.join(chained ? ' && ' : '\n') : undefined;
  return (
    <figure className={cx(s.code, s.steps, className)} aria-label={label} data-raw={exact ? '' : undefined}>
      {(label || all === undefined || steps.length > 1) && (
        <div className={s.stepsHead}>
          {label && <span className={s.stepsTitle}>{label}</span>}
          {all === undefined ? (
            <span className={s.copyHint}>{reason}</span>
          ) : steps.length > 1 && (
            <CopyButton text={all} label={ti('code.copyAll')} withLabel exact={exact} className={s.copyAll} />
          )}
        </div>
      )}
      <ol className={s.stepList}>
        {steps.map((line, i) => {
          const text = texts[i];
          const own = line.lang ?? lang;
          const hl = hlLang(own);
          const copyLabel = line.copyLabel ?? (line.caption ? ti('code.copyLine', { caption: line.caption }) : ti('code.copyLinePlain'));
          return (
            <li key={i} className={s.step}>
              {line.caption && <span className={s.caption}>{line.caption}</span>}
              <div className={s.stepLine}>
                <code
                  className={cx(s.stepCode, wrapSteps && s.wrap, prompt && s.prompt)}
                  dir={codeDir(own)}
                  translate="no"
                  {...(wrapSteps ? {} : { tabIndex: 0, role: 'region', 'aria-label': line.caption ?? label ?? ti('code.region') })}
                >
                  {isShell(own) ? shellParts(partsOf(line)) : own === 'ansi' ? ansiParts(partsOf(line)) : hl ? hlParts(partsOf(line), hl) : partsOf(line).map((p, j) => (typeof p === 'string' ? p : <Placeholder key={j} name={p.placeholder} />))}
                </code>
                {text !== undefined ? (
                  <CopyButton text={text} label={copyLabel} exact={exact} className={cx(s.copyCell, s.lineCopy)} />
                ) : (
                  <IconButton icon="copy" size="sm" label={copyLabel} isDisabled disabledReason={reason} className={cx(s.copyCell, s.lineCopy)} />
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {footer && <figcaption className={s.codeFooter}>{footer}</figcaption>}
    </figure>
  );
}

export interface CodeProps {
  /** The text safe to show. */
  children: string;
  /** A command: a line breaks between its words first, and inside one ("hoody-agent" at its hyphen) only when that word alone is
   *  wider than the line. */
  wholeWords?: boolean;
  /** Not code but the page's own words, a way through its menus ("Bots → Chat apps"): read in the page's direction. */
  pageWords?: boolean;
}

/** A short, already formatted value with no copy action. Pass only the text safe to show. Code reads from the left in every
 *  language: a right-to-left page would draw the timer "0 2 * * *" as "* * * 2 0", another timer, and "/fork" as "fork/". */
export function Code({ children, wholeWords = false, pageWords = false }: CodeProps) {
  return (
    <code className={s.codeInlineText} translate="no" title={children} {...(pageWords ? {} : { dir: 'ltr' as const })}>
      {wholeWords ? children.split(/( +)/).map((word, i) => (i % 2 === 0 ? <span key={i} className={s.codeWord}>{word}</span> : word)) : children}
    </code>
  );
}

export interface CodeLineProps {
  /** What the person types or pastes ("/setprivacy", a bot's @name, a CNAME, a path), shown in mono. */
  value: string;
  /** What Copy gives when it differs from what shows (the whole command behind a short form). */
  copy?: string;
  /** Show it as a masked id (its first 4 and last 4 characters); Copy still gives it whole. */
  masked?: boolean;
  /** The Copy button's name when "Copy this line" would not say which ("Copy the CNAME"). */
  copyLabel?: string;
  /** As on Code: the page's own words, read in the page's direction. */
  pageWords?: boolean;
  /** Extra class for the component root. */
  className?: string;
}

/** A text child is a shorthand for value. Require one source so the displayed text is unambiguous. */
type LineInput = (CodeLineProps & { children?: never }) | (Omit<CodeLineProps, 'value'> & { value?: never; children: string });

/** One inline value and its copy control. The visible text wraps and a masked value copies in full. */
export function CodeLine({ value: given, children, copy, masked, copyLabel, pageWords = false, className }: LineInput) {
  const value = given ?? children;
  const ti = useStrings(idStrings);
  const shown = masked ? maskId(value) : value;
  return (
    <span className={cx(s.codeInline, className)}>
      <Code pageWords={pageWords}>{shown}</Code>
      <CopyButton text={copy ?? value} label={copyLabel ?? ti('code.copyLinePlain')} className={cx(s.copyCell, s.codeInlineCopy)} />
    </span>
  );
}

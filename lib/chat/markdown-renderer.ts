/**
 * markdown-renderer — streaming ANSI renderer for `hoody chat`.
 *
 * Strategy:
 *   - Outside code fences: stream tokens to stdout immediately. Re-parse only
 *     the CURRENT line at `\n` to apply inline formatting (bold, italic,
 *     headings, inline code). Throttled to 30ms minimum cadence to avoid
 *     quadratic re-parse on fast streams.
 *   - Inside code fences: buffer raw bytes until the closing ``` arrives.
 *     On close: pass buffer to paste-safety.classifyShellBlock(), then render
 *     with left gutter + header + footer.
 *   - Defensive flushes: 4KB buffered OR 1.5s idle → flush the fence as
 *     "unclosed-so-far" with a notice, keep buffering subsequent deltas.
 *   - Fallback: --no-markdown / non-TTY / NO_COLOR=1 → raw pass-through.
 *
 * We intentionally do NOT bundle `marked` or `marked-terminal` (~1.4MB for
 * marked-terminal). Block parsing is done by detecting fence boundaries in
 * the incoming text stream; inline chalk formatting uses small regex-based
 * transforms. This keeps the lazy chat chunk small and avoids an AST walker
 * that's awkward to feed with streaming partial input. If we ever need
 * tables or complex lists we'll wire `marked` into the inline path only —
 * fence handling stays in this module.
 */

import chalk from 'chalk';
import {
  classifyShellBlock,
  SHELL_LANG_TAGS,
  parseExtraPatterns,
  type ClassificationResult,
} from './paste-safety.js';
import { redactBotKeys } from './redact.js';

/** 4KB buffered inside an open fence triggers a defensive flush. */
const FENCE_MAX_BUF_BYTES = 4096;
/** 1.5s of no new deltas inside an open fence triggers a defensive flush. */
const FENCE_IDLE_FLUSH_MS = 1500;
/** Minimum cadence for re-rendering the current prose line. */
const PROSE_RENDER_MIN_MS = 30;

export interface RendererOptions {
  /** Destination stream (defaults to process.stdout). */
  out?: NodeJS.WritableStream;
  /** Disable all color/formatting — emit raw text only. */
  noMarkdown?: boolean;
  /** Org-policy DANGER patterns appended to built-ins. */
  extraDangerPatternsEnv?: string;
}

export interface StreamingRenderer {
  /** Append a delta from the LLM. Emits rendered output as a side effect. */
  write(delta: string): void;
  /** Called when the stream ends. Flushes any pending buffer + trailing newline. */
  end(): void;
}

/**
 * Factory. Write the answer's text to it as it streams (`renderer.write(chunk)`), then call end().
 *
 * TTY / color detection:
 *   - out not TTY → raw mode regardless of noMarkdown flag.
 *   - NO_COLOR env set → raw mode (respects the common convention).
 *   - noMarkdown === true → raw mode.
 * Otherwise: rendered mode.
 */
export function createRenderer(opts: RendererOptions = {}): StreamingRenderer {
  const out = opts.out ?? process.stdout;
  const isTty = (out as NodeJS.WriteStream).isTTY === true;
  const forceColor = !!process.env.FORCE_COLOR && process.env.FORCE_COLOR !== '0';
  const noColor = !!process.env.NO_COLOR;
  // Chalk's own convention: FORCE_COLOR wins over non-TTY detection; NO_COLOR
  // wins over everything. We mirror that so our renderer's ANSI output matches
  // chalk's own ANSI emission decisions.
  const raw = opts.noMarkdown === true || noColor || (!isTty && !forceColor);

  if (raw) return new BotKeyRedactingRenderer(new RawRenderer(out));
  const extraDanger = parseExtraPatterns(opts.extraDangerPatternsEnv ?? process.env.HOODY_CHAT_EXTRA_DESTRUCTIVE_PATTERNS);
  return new BotKeyRedactingRenderer(new AnsiRenderer(out, extraDanger));
}

// ---------------------------------------------------------------------------
// Bot URL key redaction (both renderers)
// ---------------------------------------------------------------------------

/** A trailing piece that a later delta could complete into a Bot URL key (`hbk_` + 43). */
const BOT_KEY_STEM_AT_END = /h(?:b(?:k(?:_[A-Za-z0-9]{0,42})?)?)?$/;

/**
 * Removes Bot URL key secrets from an answer before it reaches the terminal,
 * keeping the 12-character prefix. A key can arrive split across deltas, so a
 * trailing piece that could still grow into one is held back until the next
 * delta (or end()) decides it. Held text is at most 46 characters.
 */
class BotKeyRedactingRenderer implements StreamingRenderer {
  private held = '';

  constructor(private inner: StreamingRenderer) {}

  write(delta: string): void {
    if (!delta) return;
    const text = redactBotKeys(this.held + delta);
    const stem = BOT_KEY_STEM_AT_END.exec(text);
    const cut = stem ? stem.index : text.length;
    this.held = text.slice(cut);
    if (cut > 0) this.inner.write(text.slice(0, cut));
  }

  end(): void {
    if (this.held) this.inner.write(this.held);
    this.held = '';
    this.inner.end();
  }
}

// ---------------------------------------------------------------------------
// Raw renderer (pipes, scripts, NO_COLOR)
// ---------------------------------------------------------------------------

class RawRenderer implements StreamingRenderer {
  private lastChunkEndedWithNewline = false;

  constructor(private out: NodeJS.WritableStream) {}

  write(delta: string): void {
    if (!delta) return;
    this.out.write(delta);
    this.lastChunkEndedWithNewline = delta.endsWith('\n');
  }

  end(): void {
    if (!this.lastChunkEndedWithNewline) this.out.write('\n');
  }
}

// ---------------------------------------------------------------------------
// ANSI renderer (TTY)
// ---------------------------------------------------------------------------

interface FenceState {
  lang: string;
  /** Accumulated body content (after the opening fence, before the close). */
  buf: string;
  /** When the fence was opened (ms). Used for idle-flush calc. */
  openedAt: number;
  /** ms of the last append. */
  lastAppendAt: number;
  /** Idle-flush timer handle (or undefined). */
  idleTimer: ReturnType<typeof setTimeout> | undefined;
  /** True if a defensive flush has already emitted partial content — we must
   *  render the tail when the fence finally closes. */
  partialFlushed: boolean;
  /** The first part of a line was shown already: the tail goes on in its middle. */
  midLine?: boolean;
}

class AnsiRenderer implements StreamingRenderer {
  /** Raw stream buffer — all deltas concatenated. We scan this for fence
   *  boundaries; content in front of an unparsed fence-open is safe to stream. */
  private tail = '';
  /** Rendered-but-not-yet-flushed prose accumulator (single line that's still
   *  being completed). Flushed on `\n` or throttle interval. */
  private proseLine = '';
  private lastProseRenderAt = 0;
  private proseThrottleTimer: ReturnType<typeof setTimeout> | undefined;
  /** Current fence (open) or undefined (prose mode). */
  private fence: FenceState | undefined;
  /** Whether the most-recent character written to `out` was `\n`. Used to
   *  ensure exactly one trailing newline. */
  private lastWrittenIsNewline = true;

  constructor(private out: NodeJS.WritableStream, private extraDanger: RegExp[]) {}

  write(delta: string): void {
    if (!delta) return;
    this.tail += delta;
    this.consume();
  }

  end(): void {
    // Flush any pending prose.
    if (this.proseThrottleTimer) {
      clearTimeout(this.proseThrottleTimer);
      this.proseThrottleTimer = undefined;
    }
    if (this.proseLine.length > 0) {
      this.emit(formatInline(this.proseLine, this.lastWrittenIsNewline));
      this.proseLine = '';
    }
    // An unclosed fence at EOS → render partial content with an explicit notice.
    if (this.fence) {
      const close = findClosingFence(this.tail, true, !this.fence.midLine);
      this.fence.buf += close === -1 ? this.tail : this.tail.slice(0, close.index);
      this.tail = '';
      this.clearFenceIdleTimer();
      if (close === -1) this.flushFenceAsPartial('stream ended before closing fence');
      else this.renderClosedFence();
      this.fence = undefined;
    }
    if (!this.lastWrittenIsNewline) this.emit('\n');
    if (this.tail.length > 0) {
      // Any remainder that wasn't a recognized construct — emit as prose.
      this.emit(formatInline(this.tail));
      this.tail = '';
      this.emit('\n');
    }
  }

  // -------------------------------------------------------------------------
  // Core consumer: iterate the tail buffer and dispatch fence-open / close /
  // prose logic.
  // -------------------------------------------------------------------------
  private consume(): void {
    while (this.tail.length > 0) {
      if (this.fence) {
        // Look for the closing fence with its line end; end() looks for one without.
        const close = findClosingFence(this.tail, false, !this.fence.midLine);
        if (close === -1) {
          // No close yet. Append the whole lines to the fence buffer; the last
          // one stays, as it may be the first half of the closing fence.
          let cut = this.tail.lastIndexOf('\n') + 1;
          const long = this.tail.length - cut >= FENCE_MAX_BUF_BYTES;
          if (long) cut = this.tail.length;
          this.scheduleFenceIdleTimer();
          if (cut === 0) return;
          this.fence.midLine = long;
          this.fence.buf += this.tail.slice(0, cut);
          this.tail = this.tail.slice(cut);
          this.fence.lastAppendAt = Date.now();
          this.maybeDefensiveFlush();
          return;
        }
        // Close found at index `close.index`. Consume up to and including
        // the fence marker + newline.
        this.fence.buf += this.tail.slice(0, close.index);
        this.tail = this.tail.slice(close.index + close.length);
        this.clearFenceIdleTimer();
        this.renderClosedFence();
        this.fence = undefined;
        continue;
      }

      // Prose mode — look for the NEXT fence open or `\n`.
      const lineStart = this.proseLine === '' && this.lastWrittenIsNewline;
      const open = findOpeningFence(this.tail, lineStart);
      const nl = this.tail.indexOf('\n');
      if (open === -1 && nl === -1) {
        // The first half of an opening fence waits for the rest of its line.
        if (lineStart && /^(`{1,2}|```[^`]{0,200})$/.test(this.tail)) return;
        // No boundaries. Accumulate and wait for more, but throttle render.
        this.proseLine += this.tail;
        this.tail = '';
        this.scheduleProseRender();
        return;
      }
      if (open !== -1 && (nl === -1 || open.index < nl)) {
        // A fence starts before the next newline. Flush prose up to the fence.
        this.proseLine += this.tail.slice(0, open.index);
        this.tail = this.tail.slice(open.index + open.length);
        this.flushProseLine(/*trailingNewline*/ false);
        // If there was already content after the prose line break, newline it.
        if (!this.lastWrittenIsNewline) this.emit('\n');
        this.fence = {
          lang: open.lang,
          buf: '',
          openedAt: Date.now(),
          lastAppendAt: Date.now(),
          idleTimer: undefined,
          partialFlushed: false,
        };
        continue;
      }
      // A newline before any fence — flush the prose line.
      this.proseLine += this.tail.slice(0, nl);
      this.tail = this.tail.slice(nl + 1);
      this.flushProseLine(/*trailingNewline*/ true);
    }
  }

  // -------------------------------------------------------------------------
  // Prose rendering
  // -------------------------------------------------------------------------
  private flushProseLine(trailingNewline: boolean): void {
    if (this.proseThrottleTimer) {
      clearTimeout(this.proseThrottleTimer);
      this.proseThrottleTimer = undefined;
    }
    if (this.proseLine.length > 0) {
      this.emit(formatInline(this.proseLine, this.lastWrittenIsNewline));
      this.proseLine = '';
    }
    if (trailingNewline) this.emit('\n');
  }

  private scheduleProseRender(): void {
    if (this.proseThrottleTimer) return;
    const now = Date.now();
    const sinceLast = now - this.lastProseRenderAt;
    const delay = sinceLast >= PROSE_RENDER_MIN_MS ? 0 : PROSE_RENDER_MIN_MS - sinceLast;
    this.proseThrottleTimer = setTimeout(() => {
      this.proseThrottleTimer = undefined;
      if (this.proseLine.length > 0 && !this.fence) {
        // Stream the current prose line so far WITHOUT a trailing newline;
        // it will be completed on next `\n` or end(). What stands behind an
        // open mark waits for its end, or the mark itself would be shown.
        const cut = openMarkAt(this.proseLine, this.lastWrittenIsNewline);
        this.emit(formatInline(this.proseLine.slice(0, cut), this.lastWrittenIsNewline));
        this.proseLine = this.proseLine.slice(cut);
        this.lastProseRenderAt = Date.now();
      }
    }, delay);
  }

  // -------------------------------------------------------------------------
  // Fence rendering
  // -------------------------------------------------------------------------
  private renderClosedFence(): void {
    if (!this.fence) return;
    const { lang, buf, partialFlushed } = this.fence;
    const classification = classifyShellBlock({
      lang,
      body: buf,
      extraDanger: this.extraDanger,
    });
    if (partialFlushed) {
      // Already emitted partial content + "(flushing partial)" notice. Emit
      // the lines since then and a short "(complete)" tail so the user knows
      // the fence closed.
      if (buf) renderFenceBlock(this.out, lang, buf, classification, { partial: true, partialReason: 'the rest' });
      this.lastWrittenIsNewline = true;
      this.emit(chalk.dim('— fence complete —\n'));
      return;
    }
    renderFenceBlock(this.out, lang, buf, classification);
    this.lastWrittenIsNewline = true;
  }

  private maybeDefensiveFlush(): void {
    if (!this.fence) return;
    if (this.fence.buf.length < FENCE_MAX_BUF_BYTES) return;
    this.flushFenceAsPartial('buffer size limit reached');
  }

  private scheduleFenceIdleTimer(): void {
    if (!this.fence) return;
    if (this.fence.idleTimer) return;
    this.fence.idleTimer = setTimeout(() => {
      if (!this.fence) return;
      this.fence.idleTimer = undefined;
      // The begun line too, unless it may be the closing fence.
      if (this.tail !== '' && (this.fence.midLine || !/^`{1,3}\s*$/.test(this.tail))) {
        this.fence.midLine = true;
        this.fence.buf += this.tail;
        this.tail = '';
      }
      if (this.fence.buf) this.flushFenceAsPartial('idle inside fence');
    }, FENCE_IDLE_FLUSH_MS);
  }

  private clearFenceIdleTimer(): void {
    if (this.fence?.idleTimer) {
      clearTimeout(this.fence.idleTimer);
      this.fence.idleTimer = undefined;
    }
  }

  private flushFenceAsPartial(reason: string): void {
    if (!this.fence) return;
    const { lang, buf } = this.fence;
    const classification = classifyShellBlock({
      lang,
      body: buf,
      extraDanger: this.extraDanger,
    });
    renderFenceBlock(this.out, lang, buf, classification, {
      partial: true,
      partialReason: reason,
    });
    this.fence.buf = ''; // already emitted; keep consuming new deltas
    this.fence.partialFlushed = true;
    this.clearFenceIdleTimer();
    this.lastWrittenIsNewline = true;
  }

  private emit(s: string): void {
    if (!s) return;
    this.out.write(s);
    this.lastWrittenIsNewline = s.endsWith('\n');
  }
}

// ---------------------------------------------------------------------------
// Fence detection (pure functions, exported for testing)
// ---------------------------------------------------------------------------

export interface OpeningFence {
  index: number;
  length: number; // characters consumed including the trailing newline after the fence line
  lang: string;
}

/**
 * Find the next opening fence marker. Returns the position of the three
 * backticks and the consumed length (through the newline ending the fence
 * line). The "lang" is the token after the fence on the same line.
 *
 * A valid opening fence is ``` at start-of-string OR after a `\n`, followed
 * by an optional language token, followed by `\n`. `lineStart` false: `s` goes
 * on in the middle of a line, so its own start is none.
 */
export function findOpeningFence(s: string, lineStart = true): OpeningFence | -1 {
  let from = 0;
  while (from < s.length) {
    const i = s.indexOf('```', from);
    if (i === -1) return -1;
    // Must be at a line's start.
    if (i > 0 ? s[i - 1] !== '\n' : !lineStart) {
      from = i + 3;
      continue;
    }
    // Find end of fence line.
    const lineEnd = s.indexOf('\n', i + 3);
    if (lineEnd === -1) {
      // Incomplete open — wait for more data.
      return -1;
    }
    const fenceLine = s.slice(i + 3, lineEnd);
    // If the fence line contains ``` it's actually a close on the same line
    // (not supported as both open+close; skip).
    if (fenceLine.includes('```')) {
      from = lineEnd + 1;
      continue;
    }
    const lang = fenceLine.trim();
    return { index: i, length: lineEnd - i + 1, lang };
  }
  return -1;
}

export interface ClosingFence {
  index: number;
  length: number;
}

/**
 * Find the next closing fence marker. Returns the position of the three
 * backticks and the consumed length through the following newline (if any).
 *
 * A valid closing fence is ``` at start-of-string OR after a `\n`, followed
 * by optional whitespace and a newline (or end-of-string). `whole` false: more
 * may follow `s`, so a marker without its line end may still become "```js".
 * `lineStart` false: `s` goes on in the middle of a line.
 */
export function findClosingFence(s: string, whole = true, lineStart = true): ClosingFence | -1 {
  let from = 0;
  while (from < s.length) {
    const i = s.indexOf('```', from);
    if (i === -1) return -1;
    if (i === 0 ? !lineStart : s[i - 1] !== '\n') {
      from = i + 3;
      continue;
    }
    // Rest of line must be whitespace-only to count as a close.
    const after = i + 3;
    const nl = s.indexOf('\n', after);
    if (nl === -1 && !whole) return -1;
    const rest = nl === -1 ? s.slice(after) : s.slice(after, nl);
    if (/^\s*$/.test(rest)) {
      const length = nl === -1 ? s.length - i : nl - i + 1;
      return { index: i, length };
    }
    from = after;
  }
  return -1;
}

// ---------------------------------------------------------------------------
// Inline prose formatter
// ---------------------------------------------------------------------------

/**
 * Apply chalk-based inline formatting to a single prose chunk.
 *
 *   # heading         → bold cyan (heading level collapsed; we don't style
 *                       level 2+ differently in v1 — just bold).
 *   **bold**          → bold
 *   *italic* / _it_   → italic
 *   `inline code`     → dim cyan
 *   [label](url)      → underline cyan label, then dim `url` in parens
 *
 * This is intentionally minimal. We do NOT attempt to render tables, lists,
 * or block quotes — they pass through as literal text. `lineStart` false: `s`
 * goes on in the middle of a line, where a `#` begins no heading.
 */
export function formatInline(s: string, lineStart = true): string {
  if (!s) return s;
  // Two-pass approach: first extract inline `code` spans into placeholders
  // so subsequent bold/italic regexes can't touch their content. After the
  // other transforms run, substitute the formatted code back in.
  //
  // Placeholder uses U+FFFE — a "non-character" explicitly reserved by
  // Unicode to NEVER appear in interchange (stronger guarantee than NUL
  // byte, which LLMs can theoretically emit). Even so, we pre-scrub any
  // U+FFFE from the input up front so a pathological LLM output that does
  // contain it cannot collide with our placeholder.
  const PLACEHOLDER_START = '\uFFFE\uFFFE';
  const PLACEHOLDER_END = '\uFFFE';
  const safe = s.replace(/\uFFFE/g, '');
  const codeSpans: string[] = [];
  let out = safe.replace(/`([^`\n]+)`/g, (_m, c) => {
    const idx = codeSpans.length;
    codeSpans.push(chalk.dim.cyan(c));
    return `${PLACEHOLDER_START}${idx}${PLACEHOLDER_END}`;
  });
  // Headings: line-leading # … — detect at start of string OR after newline.
  out = out.replace(/(^|\n)(#{1,6})\s+(.+?)(\n|$)/g, (m, pre, _hash, text, post) => {
    if (pre === '' && !lineStart) return m;
    return `${pre}${chalk.bold.cyan(text)}${post}`;
  });
  // Bold **...**
  out = out.replace(/\*\*([^*\n]+)\*\*/g, (_m, b) => chalk.bold(b));
  // Italic *...* or _..._ (single marker, no nesting).
  // A sign with a space behind it opens nothing: "* item", "2 * 3".
  out = out.replace(/(^|[^\w*])\*(?!\s)([^*\n]+)\*/g, (_m, pre, i) => `${pre}${chalk.italic(i)}`);
  out = out.replace(/(^|[^\w_])_(?!\s)([^_\n]+)_/g,(_m, pre, i) => `${pre}${chalk.italic(i)}`);
  // Links [label](url)
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label, url) =>
    `${chalk.underline.cyan(label)} ${chalk.dim(`(${url})`)}`,
  );
  // Substitute inline-code placeholders back.
  out = out.replace(/\uFFFE\uFFFE(\d+)\uFFFE/g, (_m, i) => codeSpans[Number(i)] ?? '');
  return out;
}

/** How far a mark that never closes may hold back the text behind it, in characters. */
const OPEN_MARK_MAX = 160;

/**
 * How much of a half-written line can be drawn now: up to the first mark whose
 * other half may still come (`**`, `*`, `_`, a backtick, a link, a heading), and
 * never the first half of a word, where a mark behind it would seem to open one.
 */
export function openMarkAt(s: string, lineStart: boolean): number {
  if (lineStart && /^#{1,6}(\s|$)/.test(s) && s.length <= OPEN_MARK_MAX) return 0;
  /** Behind the next `mark` from `from` on; 0 when there is none. `from` only grows, so no part is searched twice. */
  const found = new Map<string, number>();
  const behind = (mark: string, from: number): number => {
    let at = found.get(mark);
    if (at === undefined || (at !== -1 && at < from)) found.set(mark, at = s.indexOf(mark, from));
    return at === -1 ? 0 : at + mark.length;
  };
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    const next = s[i + 1];
    let end: number | undefined;
    if (c === '`') end = behind('`', i + 1);
    else if (c === '*' && next === '*') end = behind('**', i + 2);
    else if ((c === '*' || (c === '_' && !/\w/.test(s[i - 1] ?? ' '))) && !/\s/.test(next ?? '.')) end = behind(c, i + 1);
    else if (c === '[') {
      const label = behind(']', i + 1);
      // Only "[label](address)" is a link.
      end = label === 0 || label === s.length ? 0 : s[label] === '(' ? behind(')', label + 1) : label;
    }
    if (end === 0 && s.length - i <= OPEN_MARK_MAX) break;
    i = end || i + 1;
  }
  const word = /\w{1,40}$/.exec(s.slice(Math.max(0, i - 41), i));
  return word && word[0].length <= 40 && !/\w/.test(s[i - word[0].length - 1] ?? ' ') ? i - word[0].length : i;
}

// ---------------------------------------------------------------------------
// Fence rendering (boxed output with gutter + header + footer)
// ---------------------------------------------------------------------------

export interface RenderFenceExtras {
  partial?: boolean;
  partialReason?: string;
}

const GUTTER = '│';
const FOOTER_TEXT = 'Review before pasting. hoody chat cannot execute commands.';

/**
 * Write one fenced code block to `out`: a header line with the language (and, for a block cut short,
 * `extras.partialReason`), then the `body` lines behind a gutter. For a shell block the gutter colour
 * and a warning line follow `classification.severity`, the lines listed in `dangerLines` /
 * `reviewLines` get a warning mark, and a footer reminds the reader that nothing is executed.
 */
export function renderFenceBlock(
  out: NodeJS.WritableStream,
  lang: string,
  body: string,
  classification: ClassificationResult,
  extras: RenderFenceExtras = {},
): void {
  const isShell = classification.isShellFence;
  const gutter = (() => {
    if (!isShell) return chalk.dim(GUTTER);
    if (classification.severity === 'danger') return chalk.red.bold(GUTTER);
    if (classification.severity === 'review') return chalk.yellow(GUTTER);
    return chalk.blue(GUTTER);
  })();

  const langLabel = (lang || '').trim() || (isShell ? 'shell' : 'text');
  const headerTop = chalk.dim(`─── ${langLabel} ${extras.partial ? `(partial: ${extras.partialReason}) ` : ''}───`);
  out.write(headerTop + '\n');

  if (isShell && classification.severity === 'danger') {
    out.write(chalk.red.bold('⚠ DESTRUCTIVE SUGGESTION — verify manually') + '\n');
  } else if (isShell && classification.severity === 'review') {
    out.write(chalk.yellow('⚠ REVIEW') + '\n');
  }

  const lines = body.replace(/\n$/, '').split('\n');
  // Set lookups are O(1). The prior Array.includes scan was O(n·m); on a
  // 10k-line closed fence with many DANGER matches that pushed render time
  // into seconds.
  const dangerSet = new Set(classification.dangerLines);
  const reviewSet = new Set(classification.reviewLines);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const prefix = dangerSet.has(i)
      ? chalk.red.bold('⚠ ')
      : reviewSet.has(i)
        ? chalk.yellow('⚠ ')
        : '  ';
    out.write(`${gutter} ${prefix}${line}\n`);
  }

  if (isShell) {
    out.write(chalk.dim(`  ${FOOTER_TEXT}`) + '\n');
  }
}

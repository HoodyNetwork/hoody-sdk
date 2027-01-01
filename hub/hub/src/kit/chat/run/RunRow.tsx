// One command that ran, as one line one can read: how it went, what it was for (in the agent's own words, else the command itself), how
// long it took. Pressed it opens in place: the whole command, what it wrote (its end first), and what one can do with it.
import { useMemo, useState } from 'react';
import { BareButton } from '../../controls/BareButton';
import { Button, cx, IconButton } from '../../controls/Button';
import { CodeBlock, CopyButton } from '../../data/Ids';
import { formatShortDateTime, formatTime } from '../../format';
import { Tooltip } from '../../overlays/Overlays';
import { useStrings } from '../../strings';
import { useNow } from '../../useNow';
import { LineRow } from './LineRow';
import { failedRun, firstLine, foldText, linesIn, OUT_CHARS, OUT_LINES, tookOf, type Run } from './run.pure';
import stepStrings from '../../agent/SessionView.strings.en.json';
import { STEP_WORD } from '../../agent/stepText';
import strings from './run.strings.en.json';
import s from './run.module.css';

export interface RunActs {
  /** Puts the command at the prompt of the person's own terminal. It never runs by itself. */
  readonly onAgain?: ((command: string) => void) | undefined;
  /** Goes to the step in the talk. */
  readonly onShow?: ((id: string) => void) | undefined;
}
export interface RunRowProps extends RunActs { run: Run; open: boolean; onOpen: (open: boolean) => void }

function Took({ run }: { run: Run }) {
  const t = useStrings(strings);
  const live = run.state === 'running' && run.at !== undefined;
  const now = useNow(live);
  const ms = live ? Math.max(0, now - (run.at ?? now)) : run.ms;
  if (ms === undefined) return run.time ? <time className={s.took}>{run.time}</time> : null;
  const x = tookOf(ms, live);
  const words = x.k === 'sec' ? t('run.sec', { n: x.n }) : x.k === 'min' ? t('run.min', { m: x.m, n: x.n }) : t('run.hour', { h: x.h, m: x.m });
  return <time className={s.took}>{words}</time>;
}

export function RunRow({ run, open, onOpen, onAgain, onShow }: RunRowProps) {
  const t = useStrings(strings), ts = useStrings(stepStrings);
  const bad = failedRun(run);
  const state = run.state;
  // Ended with a code other than 0: said as a fact, in the quiet colour. What it means stands in its output.
  const ended = run.exit !== undefined ? t('run.exit', { n: run.exit }) : null;
  const code = state === 'ok' ? ended : null;
  const word = code ?? ts(STEP_WORD[state]);
  // Worked and running are said by the sign alone; every other end is said in a word as well.
  const said = code ?? (state === 'ok' || state === 'running' ? null : word);
  return (
    <LineRow
      id={run.id} state={state} word={word} plain={code !== null} open={open} onOpen={onOpen}
      note={open && run.output ? undefined : run.note}
      facts={<>
        {run.background && <span className={s.fact}>{ts('sv.step.background')}</span>}
        {ended && !code && <span className={s.fact}>{ended}</span>}
        {said && <span className={cx(s.fact, bad && s.bad)} aria-hidden="true">{said}</span>}
        <Took run={run} />
      </>}
      body={<RunBody run={run} onAgain={onAgain} onShow={onShow} />}
    >
      {run.purpose
        ? <span className={s.title} dir="auto">{run.purpose}</span>
        : <code className={cx(s.title, s.mono)} translate="no" dir="ltr">{firstLine(run.command)}</code>}
    </LineRow>
  );
}

const CMD_LINES = 12, CMD_CHARS = 900;

/** What stands under an open row. By itself for a place that shows one command alone. */
export function RunBody({ run, onAgain, onShow }: { run: Run } & RunActs) {
  const t = useStrings(strings), ts = useStrings(stepStrings);
  const [wrap, setWrap] = useState(true);
  const [allCommand, setAllCommand] = useState(false);
  const [allOutput, setAllOutput] = useState(false);
  const out = run.output ?? '';
  const cmd = useMemo(() => foldText(run.command, CMD_LINES, CMD_CHARS, false), [run.command]);
  const end = useMemo(() => foldText(out, OUT_LINES, OUT_CHARS, true), [out]);
  const lines = linesIn(run.command).length, outLines = linesIn(out).length;
  // A command that never ran has no output to speak of; of one kept without its output, nothing is claimed.
  const ranAtAll = run.state === 'ok' || run.state === 'unknown' || run.state === 'running' || (run.state === 'failed' && (run.known || !run.note));
  const quiet = run.state === 'running' ? t('run.outputLater') : run.known ? t('run.noOutput') : t('run.outputUnknown');
  return (
    <>
      <div className={s.box}>
        <CodeBlock className={s.command} code={allCommand ? run.command : cmd.text} lang="shell" label={t('run.command')} wrap={wrap} noCopy />
        {cmd.folded && (
          <BareButton className={s.all} aria-expanded={allCommand} onClick={() => setAllCommand(!allCommand)}>
            {allCommand ? t('run.less') : lines > CMD_LINES ? t('run.allLines', { n: lines }) : t('run.allText')}
          </BareButton>
        )}
        {run.cut && <p className={s.note}>{ts('sv.step.cutCommand')}</p>}
        {ranAtAll && (
          <div className={s.output} data-bad={failedRun(run) || undefined}>
            {end.folded && (
              <BareButton className={s.all} aria-expanded={allOutput} onClick={() => setAllOutput(!allOutput)}>
                {allOutput ? t('run.less') : outLines > OUT_LINES ? t('run.allLines', { n: outLines }) : t('run.allText')}
              </BareButton>
            )}
            {(allOutput || !end.folded) && run.outputCut !== undefined && <p className={s.note}>{t('run.earlier', { n: run.outputCut })}</p>}
            {out
              ? <CodeBlock className={s.command} code={allOutput ? out : end.text} lang="ansi" label={t('run.output')} wrap={wrap} noCopy />
              : <p className={s.note}>{quiet}</p>}
          </div>
        )}
      </div>
      <div className={s.acts}>
        {!run.cut && <CopyButton text={run.command} label={t('run.copyLabel')} withLabel className={s.act} />}
        {onAgain && !run.cut && <Tooltip content={t('run.againTip')}><Button size="sm" variant="ghost" icon="terminal" className={s.act} onPress={() => onAgain(run.command)}>{t('run.again')}</Button></Tooltip>}
        {onShow && <Button size="sm" variant="ghost" icon="message" className={s.act} onPress={() => onShow(run.id)}>{t('run.show')}</Button>}
        {run.at !== undefined && <span className={s.when}>{t('run.started', { time: new Date(run.at).toDateString() === new Date().toDateString() ? formatTime(run.at) : formatShortDateTime(run.at) })}</span>}
        <IconButton icon="reply" label={t('run.wrap')} size="sm" pressed={wrap} className={s.wrapAct} onPress={() => setWrap(!wrap)} />
      </div>
    </>
  );
}

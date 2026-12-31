// The commands that programs sent to a terminal: a window from the terminal's menu. A press on a row shows what it printed.
import { CodeBlock, Dialog, ErrorState, Skeleton, When, useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import { Fragment, useState } from 'react';
import type { BoardComputer } from '../computers';
import { usePrinted, useSentCommands, type SentCommand } from '../sentCommands';
import s from './sentCommands.module.css';
import strings from './sentCommands.strings.en.json';

/** Letters of a command that its row shows whole on a phone too; a longer one stands under the opened row again, in full. */
const FITS = 24;
const keyOf =(c: SentCommand): string => `${c.id}:${c.at ?? ''}`;

export function SentCommands({ computer, n, onClose }: { computer: BoardComputer | null; n: number; onClose: () => void }) {
  const t = useStrings(strings);
  return (
    <Dialog overlayId="board-terminal-sent" sign="terminal" size="xl" isOpen={!!computer} onOpenChange={(open) => { if (!open) onClose(); }} title={t('title', { n })}>
      {computer ? <List key={`${computer.id}:${n}`} computer={computer} n={n} /> : null}
    </Dialog>
  );
}

function List({ computer, n }: { computer: BoardComputer; n: number }) {
  const t = useStrings(strings);
  const q = useSentCommands(computer, n);
  const [open, setOpen] = useState<string | null>(null);
  if (q.isPending) return <Skeleton variant="text" rows={6} />;
  if (!q.list) return <ErrorState title={t('unread', { n })} onRetry={() => void q.refetch()} size="sm" />;
  return (
    <>
      <p className={s.quiet}>{t(q.list.length ? 'hint' : 'none')}</p>
      {q.list.length ? (
        <Rows label={t('title', { n })}>
          {q.list.map((c) => {
            const key = keyOf(c), isOpen = open === key;
            return (
              <Fragment key={key}>
                <ThingRow
                  name={c.command} line={c.at === null ? undefined : <When at={c.at} live="past" />} selected={isOpen}
                  onPress={() => setOpen(isOpen ? null : key)}
                  end={<span className={s.end}>{t(`state.${c.state}`, { code: c.code ?? '' })}</span>}
                />
                {isOpen ? <li className={s.open}><Output computer={computer} n={n} c={c} /></li> : null}
              </Fragment>
            );
          })}
        </Rows>
      ) : null}
    </>
  );
}

function Output({ computer, n, c }: { computer: BoardComputer; n: number; c: SentCommand }) {
  const t = useStrings(strings);
  const q = usePrinted(computer, n, c);
  if (q.isPending) return <Skeleton variant="text" rows={3} />;
  // The program forgets old results: one that was listed a moment ago may be gone.
  if (!q.printed) return <ErrorState title={t('printed.unread')} onRetry={() => void q.refetch()} size="sm" />;
  const { out, note, cut } = q.printed;
  return (
    <>
      {c.command.length > FITS ? <p className={s.command}>{c.command}</p> : null}
      {out ? <CodeBlock code={out} label={t('printed')} wrap maxHeight="md" lang="ansi" /> : null}
      {note ? <p className={s.quiet}>{note}</p> : null}
      {!out && !note ? <p className={s.quiet}>{t(c.state === 'running' || c.state === 'waiting' ? 'printed.notYet' : 'printed.none')}</p> : null}
      {cut ? <p className={s.quiet}>{t('printed.cut')}</p> : null}
    </>
  );
}

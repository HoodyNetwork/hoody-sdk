// The parts of the New Bot window that its sights share (FromNothing, the shelf, FromReady): the two ways, the shelf, the pickers for
// model and thinking level, the foot, and what stands there while the Bot is made.
import { Button, ErrorDetails, HandSign, Link, Row, RowNote, Stack, StatusLine, TextButton, shutComputerOf, useDrawer, useStrings } from '@kit';
import { type ReactNode, useEffect, useId, useMemo } from 'react';
import { ShortBase, ShortShelf, ShortWays } from '../../../../kit/shortform';
import modelWords from '../../../../kit/pickers/ModelPick.strings.en.json';
import { botLinks } from '../../links';
import { BotFigure } from '../../ready/BotFigure';
import { lineOf } from '../../ready/said';
import { onShelf } from './offered';
import strings from './strings.en.json';

export type Way = 'own' | 'ready';

/** The Hub's own sign of a pen. */
const Pencil = () => <HandSign name="pen" size={32} />;

/** The two ways to begin, at the top of the window until a ready-made Bot is chosen. */
export function StartFrom({ value, onChange, isDisabled, focus }: { value: Way; onChange: (way: Way) => void; isDisabled?: boolean; focus?: boolean }) {
  const t = useStrings(strings);
  return (
    <Stack gap={2}>
      <ShortWays<Way>
        label={t('start')} value={value} onChange={onChange} {...(isDisabled === undefined ? {} : { isDisabled })} {...(focus === undefined ? {} : { focus })}
        ways={[
          { id: 'own', picture: <Pencil />, name: t('start.own'), line: t('start.own.line') },
          { id: 'ready', picture: <BotFigure slug="plain" />, name: t('start.ready'), line: t('start.ready.line', { count: onShelf().length }) },
        ]}
      />
      <RowNote><Link variant="nav" href={botLinks.ready}>{t('start.all')}</Link></RowNote>
    </Stack>
  );
}

/** The ready-made Bots, each one press away from its form. */
export function Shelf({ onPick }: { onPick: (id: string) => void }) {
  const t = useStrings(strings);
  const items = useMemo(() => onShelf().map((b) => ({ id: b.id, picture: <BotFigure slug={b.slug} size={64} air />, name: b.title, line: t(`short.${b.slug}`), tip: lineOf(b) })), [t]);
  return <ShortShelf label={t('shelf')} items={items} onPick={onPick} />;
}

/** The computer's models could not be checked: one line with one way on, in place of every other line about the model. */
export function Unchecked({ computer, free, error, onRetry }: { computer: string; /** Hoody Free's name, where it is the chosen model. */ free?: string | undefined; /** Why the check failed: under "Details". */ error?: unknown; onRetry: () => void }) {
  const t = useStrings(strings);
  // The access rules keep the Hub out of the computer: the window's notice says so, with the way out.
  if (shutComputerOf(error) !== null) return null;
  return (
    <Row gap={2} align="center" wrap>
      <RowNote>{free ? t('model.uncheckedFree', { computer, free }) : t('model.unchecked', { computer })}</RowNote>
      <TextButton onPress={onRetry}>{t('model.again')}</TextButton>
      <ErrorDetails error={error} mode="button" />
    </Row>
  );
}

/** What a chosen plan still waits for, and that the computer did not say which plans it has. Under the model, or under the box. */
export function ModelNotes({ status, unread }: { status?: { say: 'reading' | 'pick' | 'pickKey' | 'noneNamed' | string; name: string; missing?: string } | undefined; /** Ask again. */ unread?: (() => void) | undefined }) {
  const t = useStrings(strings);
  const tm = useStrings(modelWords);
  return (
    <>
      {status ? <StatusLine>{status.say === 'reading' ? tm('row.reading') : tm(`row.${status.say}` as 'row.pick', { name: status.name, missing: status.missing ?? '' })}</StatusLine> : null}
      {unread ? <Row gap={2} align="center"><RowNote>{t('model.unread')}</RowNote><TextButton onPress={unread}>{tm('row.look')}</TextButton></Row> : null}
    </>
  );
}

export interface FootProps {
  /** Above the buttons: a refusal, a warning, what comes first. */
  said?: ReactNode;
  /** Small pickers on a line of their own. */
  set?: ReactNode;
  /** At the start, on the button's line: "More". */
  start?: ReactNode;
  submitLabel: string;
  onSubmit: () => void;
  /** The press waits on a read: nothing is in flight, the window still closes. */
  waiting?: boolean;
  isDisabled?: boolean;
  disabledReason?: string | undefined;
  /** A step inside the form has the main button now. */
  quiet?: boolean;
}

/** Tells the window what goes on, where no foot does: while something is on its way it waits, with an unknown end it closes unasked. */
export function GoesOn({ busy = false, pending = false }: { busy?: boolean; pending?: boolean }) {
  const report = useDrawer()?.reportOutcome;
  const reporter = useId();
  useEffect(() => { report?.(reporter, { pending, busy }); }, [report, reporter, pending, busy]);
  useEffect(() => (report ? () => report(reporter, null) : undefined), [report, reporter]);
  return null;
}

/** The window's foot; closing is the cross and Escape. */
export function Foot({ said, set, start, submitLabel, onSubmit, waiting = false, isDisabled = false, disabledReason, quiet = false }: FootProps) {
  return (
    <ShortBase said={said} set={set} start={start}>
      <Button variant={quiet ? 'secondary' : 'primary'} busy={waiting} isDisabled={isDisabled} {...(disabledReason !== undefined ? { disabledReason } : {})} onPress={onSubmit}>{submitLabel}</Button>
    </ShortBase>
  );
}

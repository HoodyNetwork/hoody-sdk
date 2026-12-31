// The fields and lines of "a command on this computer" that more than one window draws: Keep a program running (../keep) and
// Run a program (../run). Each group takes useAdd's state and draws its own part of the form; which part stands where is the
// window's. What is checked and sent is useAdd's and add.ts's.
import { Band, EnvRows, HeldBand, NumberTextField, Outcome, SegmentedControl, Stack, Switch, TextField, type StringKey } from '@kit';
import { StartTwo } from '../../../kit/start';
import { dismissAdd } from './add';
import type { AddMode, PortMode } from './addform';
import type { AdvProblem } from './advanced';
import { applyPreset } from './form';
import { text as sbText } from './SandboxEditor';
import { SandboxFields } from './SandboxFields';
import type strings from './strings.en.json';
import type { Add, Shown } from './useAdd';

type Key = StringKey<typeof strings>;
type T = (k: Key, v?: Record<string, string | number>) => string;

/** What the last press said: refused by the computer, or not sent and why. */
export function NoteLine({ t, out, mode, name }: { t: T; out: NonNullable<Shown>; mode: AddMode; name: string }) {
  if (out.kind === 'stale') return <Outcome outcome="not_sent" title={t('np.out.stale')} wrap /* noDetails: core refused before the send; add.ts keeps only the outcome */ />;
  if (out.kind === 'refused') {
    const title = out.tooLarge ? t('np.out.tooLarge') : t(mode === 'keep' ? 'np.out.refused' : 'np.out.refusedOnce');
    const detail = out.withheld ? t('np.out.withheld') : out.text;
    return <Outcome outcome="failed" title={title} {...(detail && !out.tooLarge ? { detail } : {})} wrap /* noDetails: add.ts keeps the daemon's cleaned text (detail), never the rejection, and withholds one that holds an environment value */ />;
  }
  // Only the window's own button may start a fresh check and send: no retry on this line (it could create a program). The
  // check is what failed (its title says the program was not sent): the rejection's own sentence says why, with Details.
  if (out.why === 'read') return <Outcome outcome="failed" title={t('np.out.unchecked')} error={out.error} wrap />;
  const words: Record<typeof out.why, Key> = {
    taken: mode === 'keep' ? 'np.out.taken' : 'np.out.takenOnce',
    held: 'np.out.held',
    storage: 'np.out.storage',
    full: 'np.out.full',
    account: 'np.out.generic',
    core: 'np.out.generic',
  };
  return <Outcome outcome="not_sent" title={t(words[out.why], { name })} wrap /* noDetails: nothing was sent, so there is no rejection */ />;
}

/** The environment rows' problems, by variable name and row, never by value. */
export function EnvProblems({ t, problems }: { t: T; problems: readonly AdvProblem[] }) {
  const env = problems.filter((p) => p.field === 'env');
  if (!env.length) return null;
  return (
    <Band tone="danger" /* noDetails: the Hub's own checks of the rows; nothing was sent */>
      <div data-np-focus tabIndex={-1}>
        <Stack gap={1}>
          <span>{t('np.err.env')}</span>
          {env.map((p) => (
            <span key={`${p.row}:${p.code}`} data-np-env-problem={p.row}>
              {p.code === 'envName' && !p.name ? t('np.err.envNameEmpty', { n: (p.row ?? 0) + 1 }) : t(`np.err.${p.code}` as Key, { name: p.name ?? '' })}
            </span>
          ))}
        </Stack>
      </div>
    </Band>
  );
}

/** An earlier send without an answer: Check (a read, never a resend) and a warned Stop tracking. */
export function HeldAdd({ add, overlayId }: { add: Add; overlayId: string }) {
  const { t, pend, checked } = add;
  if (!pend) return null;
  const name = pend.meta.name ?? '';
  // What the last Check of this hold said while it stays held: the band's one line, until the next check.
  const line = checked && checked.hold === pend.hold.id && (checked.r === 'notYet' || checked.r === 'readFailed' || checked.r === 'inFlight' || checked.r === 'listed' || checked.r === 'notStopped')
    ? t(`np.check.${checked.r}`, { name: checked.name }) : undefined;
  return (
    <div data-np-held={pend.hold.id}>
      {/* Keyed by the hold: a newer send's band starts with no check under way and no question open. */}
      <HeldBand
        key={pend.hold.id}
        text={t(pend.meta.mode === 'keep' ? 'np.held.keep' : 'np.held.once', { name })}
        readOnly={false}
        inFlight={!!pend.hold.inFlight}
        note={line ?? t(pend.hold.inFlight ? 'np.check.inFlight' : 'np.held.body')}
        onCheck={() => add.check(pend.hold.id, name)}
        onDismiss={async () => {
          // The hold as it was shown when the question opened. Only core's own answer ends it: a removal it refused or
          // could not store leaves the band, with a line saying so.
          const was = pend.hold;
          const freed = await dismissAdd(was);
          if (add.mounted.current) add.setChecked(freed ? null : { hold: was.id, r: 'notStopped', name });
        }}
        overlayId={overlayId}
        dismissTitle={t('np.dismissT')}
        dismissBody={t('np.dismissBody', { name })}
        dismissGo={t('np.dismissGo')}
      />
    </div>
  );
}

/** Its port: none, one, or a range with one copy per port. `label`: the window's own name for the choice. */
export function PortFields({ add, label }: { add: Add; label: string }) {
  const { t, typed, busy, inputOf, onEnter, onNumberEnter } = add;
  return (
    <Stack gap={3}>
      <SegmentedControl<PortMode> label={label} fullWidth value={typed.ports} onChange={add.set('ports')} isDisabled={busy}
        items={(['none', 'one', 'range'] as const).map((m) => ({ id: m, label: t(`np.ports.${m}`) }))} />
      {typed.ports === 'one' ? <NumberTextField label={t('np.port')} description={t('np.port.d')} minValue={1} maxValue={65535} value={typed.port} onChange={add.set('port')} inputRef={inputOf('port')} onEnter={onNumberEnter} errorMessage={add.errOf('port')} isDisabled={busy} /> : null}
      {typed.ports === 'range' ? (
        <>
          <StartTwo>
            <NumberTextField label={t('np.rangeStart')} description={t('np.range.d')} minValue={1} maxValue={65535} value={typed.rangeStart} onChange={add.set('rangeStart')} inputRef={inputOf('rangeStart')} onEnter={onNumberEnter} errorMessage={add.errOf('rangeStart')} isDisabled={busy} />
            <NumberTextField label={t('np.rangeEnd')} minValue={1} maxValue={65535} value={typed.rangeEnd} onChange={add.set('rangeEnd')} inputRef={inputOf('rangeEnd')} onEnter={onNumberEnter} errorMessage={add.errOf('rangeEnd')} isDisabled={busy} />
          </StartTwo>
          <TextField label={t('np.portParam')} description={t('np.portParam.d')} mono placeholder={t('np.portParam.ph')} value={typed.portParam} onChange={add.set('portParam')} inputRef={inputOf('portParam')} onKeyDown={onEnter} errorMessage={add.errOf('portParam')} isDisabled={busy} />
        </>
      ) : null}
    </Stack>
  );
}

/** Names and values the program reads when it starts. `labelHidden`: the window names them right above. */
export function EnvFields({ add, labelHidden = false }: { add: Add; labelHidden?: boolean }) {
  const { t, env, setEnv, envNext, busy, setShown } = add;
  return (
    <>
      <EnvRows
        rows={env}
        onEdit={(id, p) => {
          if (busy) return;
          setEnv((l) => l.map((r) => (r.id === id ? { ...r, ...p } : r)));
          setShown(null);
        }}
        onRemove={(id) => {
          if (busy) return;
          setEnv((l) => l.filter((r) => r.id !== id));
          setShown(null);
        }}
        onAdd={() => { if (!busy) setEnv((l) => [...l, { id: envNext.current++, key: '', value: '' }]); }}
        label={t('np.env')}
        description={t('np.env.d')}
        helpBelow
        labelHidden={labelHidden}
        labels={{
          key: (n) => t('np.envKey', { n }),
          value: (n) => t('np.envValue', { n }),
          remove: (n) => t('np.envRemove', { n }),
          keyHint: t('np.envKeyHint'),
          valueHint: t('np.envValueHint'),
          add: t('np.envAdd'),
        }}
        isDisabled={busy}
      />
      <EnvProblems t={t} problems={add.showErrors ? add.advProblems : []} />
    </>
  );
}

/** Whether its output is kept in log files, and how much of it. */
export function LogFields({ add }: { add: Add }) {
  const { t, adv, setA, busy, inputOf, onNumberEnter } = add;
  return (
    <>
      <Switch label={t('np.logs')} description={t('np.logs.d')} isSelected={adv.logs} onChange={setA('logs')} isDisabled={busy} />
      {adv.logs ? (
        <StartTwo>
          <NumberTextField label={t('np.logSize')} description={t('np.logSize.d')} unit="MB" minValue={0} value={adv.logSizeMb} onChange={setA('logSizeMb')} inputRef={inputOf('logSizeMb')} onEnter={onNumberEnter} errorMessage={add.advErr('logSizeMb')} isDisabled={busy} />
          <NumberTextField label={t('np.logBackups')} description={t('np.logBackups.d')} minValue={0} value={adv.logBackups} onChange={setA('logBackups')} inputRef={inputOf('logBackups')} onEnter={onNumberEnter} errorMessage={add.advErr('logBackups')} isDisabled={busy} />
        </StartTwo>
      ) : null}
    </>
  );
}

/** What it may use: the Sandbox panel's own fields, judged against the draft. */
export function LimitFields({ add }: { add: Add }) {
  const { t, busy } = add;
  return (
    <div data-np-sandbox>
      <Stack gap={4}>
        {add.showErrors && add.sbProgramProblems.length > 0 ? (
          <Band tone="danger" /* noDetails: the Hub's own checks of the draft; nothing was sent */>
            <div data-np-focus tabIndex={-1}>
              <Stack gap={1}>
                <span>{t('np.sb.programProblems')}</span>
                {add.sbProgramProblems.map((x) => <span key={x.code + (x.vars?.name ?? '')} data-sb-program-problem>{sbText(t, x)}</span>)}
              </Stack>
            </div>
          </Band>
        ) : null}
        <SandboxFields
          form={add.sb} known={add.facts} used={add.sbUsed} busy={busy} locked={busy} set={add.setS} errOf={add.sbErrOf}
          onPreset={(pr) => {
            if (busy) return;
            add.setSb(applyPreset(add.sb, pr, add.facts));
            add.setSbUsed(pr);
            add.setShown(null);
          }}
        />
      </Stack>
    </div>
  );
}

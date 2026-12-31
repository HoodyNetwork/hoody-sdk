// The sandbox fields on the web: the same fields, words and checks as SandboxFields, each asked once. Two arrangements of
// one set of parts: the Sandbox window (SandboxWindow) begins with the ready-made limits as cards and folds the rest behind
// its present value; inside a part of Keep a program running the fields stand open under a row of ready-made starts.
import { Band, Button, Checkbox, CheckboxGroup, Disclosure, PixelSign, RadioGroup, RowNote, Select, Stack, SubSection, TextField, useStrings, type PixelSignName, type StringKey } from '@kit';
import { useState, type ReactNode } from 'react';
import { StartFold, StartFolds, StartForm } from '../../../kit/start';
import { presetBlocked, presetOn, pressCard, toBlock, type CardPress, type Field, type Form, type Preset } from './form';
import type { SandboxFieldsProps } from './SandboxFields';
import strings from './strings.en.json';
import { blockGroups, type BlockGroup } from './words';
import s from './SandboxWeb.module.css';

type Key = StringKey<typeof strings>;
type Part = Pick<SandboxFieldsProps, 'form' | 'set' | 'errOf' | 'locked'>;
/** Folders as examples: the same in every language. */
const FOLDER_EXAMPLE = { writable: '/home/user/my-app/data', hidden: '/home/user/my-app/private' } as const;
const MODE_SIGN = { full: 'web', restricted: 'shield', none: 'lock' } as const;
const LIMITS = ['maxMemory', 'maxCpu', 'maxPids', 'maxOpenFiles', 'maxFileSize'] as const;
const PRESET_SIGN: Readonly<Record<Preset, PixelSignName>> = { noNetwork: 'lock', noOutgoingTcp: 'shield', readOnly: 'folder', limits: 'pulse' };

/** What it may read and change. `brief`: a field that does nothing yet stays away until its switch is on. */
function Files({ form, set, errOf, locked, brief = false }: Part & { brief?: boolean }) {
  const t = useStrings(strings);
  const held = locked ? { isDisabled: true } : {};
  return (
    <>
      <Checkbox label={t('sb.ed.readOnlyRoot')} isSelected={form.readOnlyRoot} onChange={set('readOnlyRoot')} {...held} />
      <div className={s.pair}>
        {brief && !form.readOnlyRoot && !form.writable.trim() ? null : <TextField label={t('sb.ed.writable')} description={t(brief ? 'sb.ed.path.d' : 'sb.ed.writable.d')} multiline rows={2} mono placeholder={FOLDER_EXAMPLE.writable} value={form.writable} onChange={set('writable')} errorMessage={errOf('writable')} {...held} />}
        <TextField label={t('sb.ed.hidden')} description={t('sb.ed.hidden.d')} multiline rows={2} mono placeholder={FOLDER_EXAMPLE.hidden} value={form.hidden} onChange={set('hidden')} errorMessage={errOf('hidden')} {...held} />
      </div>
    </>
  );
}

function Network({ form, known, set, errOf, locked }: Part & Pick<SandboxFieldsProps, 'known'>) {
  const t = useStrings(strings);
  // The computer refuses no network for a program that names a port: the card says so and can't be chosen.
  const noNone = form.mode === 'none' ? null : presetBlocked('noNetwork', known);
  const held = locked ? { isDisabled: true } : {};
  const connectOff = form.mode !== 'restricted' && form.connectPorts.trim() === '';
  return (
    <>
      <RadioGroup
        variant="cards"
        label={t('sb.ed.mode')}
        errorMessage={errOf('mode')}
        value={form.mode}
        onChange={set('mode')}
        {...held}
        options={(['full', 'restricted', 'none'] as const).map((m) => ({ value: m, picture: MODE_SIGN[m], label: t(`sb.ed.mode.${m}` as Key), ...(m === 'none' && noNone ? { isDisabled: true, description: t(`sb.card.noNetwork.${noNone}` as Key) } : { description: t(`sb.ed.mode.${m}.d` as Key) }) }))}
      />
      <div className={s.pair}>
        <Select<'program' | 'list'>
          label={t('sb.ed.bindMode')}
          value={form.bindMode}
          onChange={set('bindMode')}
          {...held}
          options={[{ value: 'program', label: t('sb.ed.bindMode.program') }, { value: 'list', label: t('sb.ed.bindMode.list') }]}
        />
        {form.bindMode === 'list' ? (
          <TextField label={t('sb.ed.bindPorts')} description={t('sb.ed.bindPorts.d')} mono value={form.bindPorts} onChange={set('bindPorts')} errorMessage={errOf('bindPorts')} {...held} />
        ) : null}
        {connectOff ? null : (
          <TextField label={t('sb.ed.connectPorts')} description={t('sb.ed.connectPorts.d')} mono value={form.connectPorts} onChange={set('connectPorts')} errorMessage={errOf('connectPorts')} {...held} />
        )}
      </div>
      {form.bindMode === 'program' && errOf('bindPorts') && <Band tone="danger" /* noDetails: the Hub's own check of the field; nothing was sent */>{errOf('bindPorts')}</Band>}
    </>
  );
}

/** Who may connect to it, and UDP. */
function Inbound({ form, set, errOf, locked }: Part) {
  const t = useStrings(strings);
  const held = locked ? { isDisabled: true } : {};
  const line = (k: 'ingressFrom' | 'rate') => (
    <TextField label={t(`sb.ed.${k}`)} description={t(`sb.ed.${k}.d`)} mono value={form[k]} onChange={set(k)} errorMessage={errOf(k)} {...held} />
  );
  return (
    <>
      {line('ingressFrom')}
      {line('rate')}
      <Checkbox label={t('sb.ed.allowPlatform')} description={t('sb.ed.allowPlatform.d')} isSelected={form.allowPlatform} onChange={set('allowPlatform')} {...held} />
      <Checkbox label={t('sb.ed.udpDeny')} isSelected={form.udpDeny} onChange={set('udpDeny')} {...held} />
    </>
  );
}

function Resources({ form, set, errOf, locked, brief = false }: Part & { brief?: boolean }) {
  const t = useStrings(strings);
  const held = locked ? { isDisabled: true } : {};
  const tmpSize = brief && !form.privateTmp && !form.tmpSize.trim() ? null : (
    <TextField label={t('sb.ed.tmpSize')} description={t('sb.ed.tmpSize.d')} mono value={form.tmpSize} onChange={set('tmpSize')} errorMessage={errOf('tmpSize')} {...held} />
  );
  return (
    <>
      <div className={s.thirds}>
        {LIMITS.map((k) => (
          <TextField key={k} label={t(`sb.ed.${k}`)} description={t(`sb.ed.${k}.d`)} mono value={form[k]} onChange={set(k)} errorMessage={errOf(k)} {...held} />
        ))}
        {tmpSize}
      </div>
      <Checkbox label={t('sb.ed.privateTmp')} isSelected={form.privateTmp} onChange={set('privateTmp')} {...held} />
    </>
  );
}

function Docker({ form, set, locked }: Part) {
  const t = useStrings(strings);
  return <Checkbox label={t('sb.ed.keepDocker')} description={t('sb.ed.keepDocker.d')} isSelected={form.keepDocker} onChange={set('keepDocker')} {...(locked ? { isDisabled: true } : {})} />;
}

const FILES: readonly Field[] = ['writable', 'hidden'];
const NETWORK: readonly Field[] = ['mode', 'bindPorts', 'connectPorts', 'ingressFrom', 'rate'];
const RESOURCES: readonly Field[] = [...LIMITS, 'tmpSize'];

/** The Sandbox window: ready-made limits as cards, several can hold at once; then files, network and limits, one line each
 *  with what is set there. A line opens by itself when something in it must be typed or put right. */
export function SandboxWindow({ presets, form, known, busy, set, errOf, locked, inboundNote, end }: SandboxFieldsProps & { presets: readonly Preset[]; end?: ReactNode }) {
  const t = useStrings(strings);
  const part = { form, set, errOf, ...(locked ? { locked } : {}) };
  const on = presets.filter((pr) => presetOn(form, pr));
  // Opened or shut by the person; an error, or a port that must be named, holds its line open.
  const [open, setOpen] = useState<Readonly<Record<string, boolean>>>({});
  const groups = blockGroups(t, toBlock(form) ?? {});
  /** What is set there, as many words as one line holds, and how much more there is. */
  const said = (atMost: number, ...names: BlockGroup['name'][]) => {
    const all = groups.filter((g) => names.includes(g.name)).flatMap((g) => g.said);
    if (all.length === 0) return t('sb.ed.noLimit');
    return all.length > atMost ? t('sb.ed.moreSet', { first: all.slice(0, atMost).join(', '), count: all.length - atMost }) : all.join(', ');
  };
  // The last press on each card: the next one puts back what it changed.
  const [pressed, setPressed] = useState<Partial<Record<Preset, CardPress>>>({});
  const limitsOf = (f: Form) => blockGroups(t, toBlock(f) ?? {}).find((g) => g.name === 'sb.ed.resources')?.said.join(', ') ?? '';
  /** The card of the limits says the person's own: what is set, or what a press just took off. */
  const limitsLine = () => {
    if (on.includes('limits')) return limitsOf(form) ? `${limitsOf(form)}.` : t('sb.card.limits.d');
    const taken = pressed.limits ? limitsOf({ ...form, ...pressed.limits.was }) : '';
    return taken ? t('sb.card.limits.off', { what: taken }) : t('sb.card.limits.d');
  };
  const fold = (id: 'files' | 'network' | 'resources', sign: PixelSignName, answer: string, fields: readonly Field[], needs: boolean, body: ReactNode) => (
    <StartFold sign={sign} title={t(`sb.ed.${id}`)} answer={answer} isOpen={needs || fields.some((f) => errOf(f) !== undefined) || !!open[id]} onOpenChange={(o) => setOpen((was) => ({ ...was, [id]: o }))}>
      {body}
    </StartFold>
  );
  const change = (next: string[]) => {
    const pr = presets.find((x) => next.includes(x) !== on.includes(x));
    if (!pr) return;
    const { change: to, press } = pressCard(form, pr, known, pressed[pr]);
    setPressed((was) => ({ ...was, [pr]: press }));
    for (const k of Object.keys(to) as (keyof Form)[]) set(k)(to[k] as never);
  };
  return (
    <StartForm><div className={s.window}>
      <CheckboxGroup variant="cards" columns={2} label={t('sb.ed.presets')} value={on} onChange={change} isDisabled={busy || !!locked}>
        {presets.map((pr) => {
          const why = on.includes(pr) ? null : presetBlocked(pr, known);
          return (
            <Checkbox
              key={pr}
              value={pr}
              isDisabled={!!why}
              label={<span className={s.cardName}><PixelSign name={PRESET_SIGN[pr]} size={24} />{t(`sb.card.${pr}` as Key)}</span>}
              {...(why
                ? { disabledReason: t(`sb.card.${pr}.${why}` as Key) }
                : { description: pr === 'limits' ? limitsLine() : t(`sb.card.${pr}.d` as Key) })}
            />
          );
        })}
      </CheckboxGroup>
      {/* A caution on the whole form is never inside a closed line. */}
      {inboundNote}
      {form.keepDocker && <Band tone="warn" /* noDetails: what the choice in Limits means; nothing failed */>{t('sb.ed.keepDocker.on')}</Band>}
      <StartFolds>
        {fold('files', 'folder', said(2, 'sb.ed.files'), FILES, false, <Files {...part} brief />)}
        {fold('network', 'web', said(1, 'sb.ed.network'), NETWORK, form.mode === 'restricted' && form.bindMode === 'list' && form.bindPorts.trim() === '', (
          <>
            <Network {...part} known={known} />
            <div className={s.pair}><Inbound {...part} /></div>
          </>
        ))}
        {fold('resources', 'pulse', said(2, 'sb.ed.resources', 'sb.ed.docker'), RESOURCES, false, (
          <>
            <Resources {...part} brief />
            <Docker {...part} />
          </>
        ))}
      </StartFolds>
      {end}
    </div></StartForm>
  );
}

export function SandboxWeb({ presets, form, known, used, busy, set, errOf, onPreset, locked, inboundNote }: SandboxFieldsProps & { presets: readonly Preset[] }) {
  const t = useStrings(strings);
  const part = { form, set, errOf, ...(locked ? { locked } : {}) };
  const blocked = presets.flatMap((pr) => {
    const why = presetBlocked(pr, known);
    return why ? [t(`sb.ed.preset.${pr}.${why}` as Key)] : [];
  });
  // Pressed open or shut by the person; until then a fold is open only for what it holds.
  const [more, setMore] = useState<boolean | null>(null);
  const moreHolds = form.ingressFrom.trim() !== '' || form.rate.trim() !== '' || form.udpDeny || form.keepDocker;
  const moreWrong = !!(errOf('ingressFrom') || errOf('rate'));
  return (
    <>
      <SubSection title={t('sb.ed.presets')} state={{ kind: 'ready' }}>
        <Stack gap={2}>
          <div className={s.presets} role="group" aria-label={t('sb.ed.presets')}>
            {presets.map((pr) => (
              <Button key={pr} chip={false} isDisabled={!!presetBlocked(pr, known) || busy || !!locked} onPress={() => onPreset(pr)} aria-label={t('sb.ed.applyPreset', { preset: t(`sb.ed.preset.${pr}` as Key) })}>
                {t(`sb.ed.preset.${pr}` as Key)}
              </Button>
            ))}
          </div>
          <div role="status" /* reason: mounted empty before a press so the live region exists before its message */>
            {used ? <RowNote>{t('sb.ed.usedWeb', { preset: t(`sb.ed.preset.${used}` as Key), what: used === 'limits' ? t('sb.ed.limitsWeb', { memory: form.maxMemory, count: form.maxPids }) : t(`sb.ed.preset.${used}.d` as Key) })}</RowNote> : null}
          </div>
          {blocked.map((why) => <RowNote key={why}>{why}</RowNote>)}
        </Stack>
      </SubSection>

      <SubSection title={t('sb.ed.files')}><Files {...part} /></SubSection>

      <SubSection title={t('sb.ed.network')}>
        <Network {...part} known={known} />
        {/* A caution on the whole form is never inside a closed fold. */}
        {inboundNote}
      </SubSection>

      <SubSection title={t('sb.ed.resources')} state={{ kind: 'ready' }}><Resources {...part} /></SubSection>

      <Disclosure title={t('sb.ed.moreWeb')} description={t('sb.ed.moreWeb.d')} isExpanded={moreWrong || (more ?? moreHolds)} onExpandedChange={setMore}>
        <Stack gap={4}>
          <div className={s.pair}>
            <Inbound {...part} />
            <Docker {...part} />
          </div>
          {form.keepDocker && <Band tone="warn" /* noDetails: what the choice above means; nothing failed */>{t('sb.ed.keepDocker.on')}</Band>}
        </Stack>
      </Disclosure>
    </>
  );
}

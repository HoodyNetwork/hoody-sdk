// AI → Knowledge → Skills, one skill: what a person decides about it, in the order they decide it: whether agents can use it,
// whether it is trusted with the commands that would allow, its files, and the technical facts in a fold. One body for both places
// that show a skill: the page (List.tsx) and beside a message (Beside.tsx), so neither knows less than the other.
// On/off is sent once; a lost answer is "may have gone through" with Check again (a read) until a fresh list shows the value.
import { useActionLink } from '../../auto/actionLink';
import { Button, ConfirmDialog, Disclosure, Facts, Outcome, SettingGroup, SettingRow, SettingSwitch, Stack, StatusPill, useStrings, type Fact, type Tone } from '@kit';
import { refusal } from '@core';
import { useState } from 'react';
import { type SkillsAt, useToggle } from './data';
import { SkillFiles, type ShownComputer } from './Files';
import { type SkillRow, type SkillStatus, canSwitch, statusOf } from './logic';
import strings from './strings.en.json';
import { SkillTrust } from './Trust';
import { Cols, Part } from '../../place/Place';

type T = ReturnType<typeof useStrings<typeof strings>>;

const STATUS_TONE: Record<SkillStatus, Tone> = { on: 'ok', off: 'neutral', onUntrusted: 'accent', onChanged: 'danger', offChanged: 'danger', shadowed: 'neutral', broken: 'danger' };

export function SkillStatusPill({ row }: { row: SkillRow }) {
  const t = useStrings(strings);
  const s = statusOf(row);
  return <StatusPill tone={STATUS_TONE[s]} dot>{t(`state.${s}`)}</StatusPill>;
}

export function SkillBody({ row, rows, at, computer }: { row: SkillRow; rows: readonly SkillRow[]; at: SkillsAt; computer: ShownComputer | undefined }) {
  const t = useStrings(strings);
  return (
    <Cols
      main={<SkillTrust row={row} at={at} />}
      side={(
        <>
          <Part title={t('use.title')}><Use row={row} rows={rows} at={at} t={t} /></Part>
          <SkillFiles row={row} at={at} computer={computer}>
            <Disclosure title={t('facts.title')} description={t('facts.line')}>
              <Facts items={factsOf(row, t)} layout="spec" columns={1} featured={0} />
            </Disclosure>
          </SkillFiles>
        </>
      )}
    />
  );
}

function factsOf(row: SkillRow, t: T): Fact[] {
  const list = (xs: readonly string[]) => (xs.length ? xs.join(', ') : t('none'));
  const out: Fact[] = [{ label: t('fact.where'), value: t(`where.${row.root}`) }, { label: t('fact.folder'), value: row.id, copy: row.id, wide: true }];
  // The parser's own text is never shown (Errors rule): a fixed sentence says it could not be read.
  if (row.parseErr) out.push({ label: t('fact.error'), value: t('fact.errorValue'), wide: true });
  else {
    if (row.model) out.push({ label: t('fact.model'), value: row.model, mono: true });
    out.push({ label: t('fact.tools'), value: list(row.allowedTools) });
  }
  return out;
}

/** The on/off switch (only the copy in use, parsed), its words, and the change's outcome. */
function Use({ row, rows, at, t }: { row: SkillRow; rows: readonly SkillRow[]; at: SkillsAt; t: T }) {
  const runner = useToggle(at, row.name);
  const [asked, setAsked] = useState(false);
  // The value the last press sent: "Turned on/off" names it, whatever the list shows while it is re-read.
  const [last, setLast] = useState<boolean | null>(null);
  const held = runner.outcome?.kind === 'pending';
  useActionLink('toggle-', true, (what) => {
    if (what === 'stop' && held && !runner.elsewhere && canSwitch(row)) setAsked(true);
  });
  if (!canSwitch(row)) {
    const used = rows.find((r) => r.name === row.name && canSwitch(r));
    const text = row.state === 'broken' ? t('use.broken') : t('use.shadowed', { where: used ? t(`where.${used.root}`) : t('where.other') });
    return <SettingGroup label={t('use.title')}><SettingRow label={t('use.not')} help={text} /></SettingGroup>;
  }
  const on = row.disabled === false;
  const waits = row.trust === 'untrusted' || row.trust === 'changed';
  const sent = runner.held as { disabled?: unknown } | null;
  const heldState = sent && typeof sent.disabled === 'boolean' ? t(sent.disabled ? 'use.off' : 'use.on') : '';
  return (
    <Stack gap={2}>
      <SettingGroup label={t('use.title')}>
        <SettingSwitch
          label={t('use.switch')}
          help={t(!waits ? 'use.note' : on ? 'use.untrustedOn' : 'use.untrustedOff')}
          isSelected={on}
          isDisabled={runner.busy || held}
          onChange={(next) => { setLast(next); void runner.run({ ...at, name: row.name, disabled: !next }); }}
        />
      </SettingGroup>
      <Outcome
        outcome={runner.outcome}
        onCheck={held ? runner.check : undefined}
        doneText={t((last ?? on) ? 'use.done.on' : 'use.done.off')}
        detail={held ? (runner.elsewhere ? t('use.heldElsewhere', { name: row.name }) : heldState ? t('use.held', { name: row.name, state: heldState }) : undefined) : undefined}
        error={refusal(runner.outcome)}
      />
      {held && !runner.elsewhere && (
        <Button size="sm" variant="ghost" onPress={() => setAsked(true)}>{t('use.dismiss')}</Button>
      )}
      <ConfirmDialog sign="book"
        overlayId="ai-skill-toggle-stop"
        isOpen={asked}
        onOpenChange={setAsked}
        title={t('use.dismissTitle')}
        body={t('use.dismissBody')}
        confirmLabel={t('use.dismiss')}
        onConfirm={() => { setAsked(false); void runner.dismiss(); }}
      />
    </Stack>
  );
}

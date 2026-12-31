// One skill that was just brought over, in the window that did it (Import.tsx): turned on and trusted with one press, after a look at
// what that lets it run. Two changes, trust first, so it is never on without it; the agent refuses the trust if its files changed
// since they were copied. Never by itself: each skill has its own press and its own question.
import { Button, CodeBlock, ConfirmDialog, Outcome, Stack, TextButton, useStrings } from '@kit';
import { refusal } from '@core';
import { useState } from 'react';
import { type SkillsAt, useToggle } from './data';
import { SkillStatusPill } from './Detail';
import type { SkillRow } from './logic';
import { canTrust, relDirOf, useTrust } from './trust';
import { useComputerName } from '../../useComputerName';
import own from './bring.strings.en.json';
import strings from './strings.en.json';
import s from './Import.module.css';

export function TurnOn({ at, row, onOpen }: { at: SkillsAt; row: SkillRow; onOpen: () => void }) {
  const t = useStrings(own);
  const name = useComputerName(at.target.container.id);
  const tl = useStrings(strings);
  const trust = useTrust(at, row.id);
  const turn = useToggle(at, row.name);
  const [ask, setAsk] = useState(false);
  const trusted = row.trust === 'trusted' || row.trust === 'local';
  const busy = trust.busy || turn.busy;
  const bad = [trust, turn].find((x) => x.outcome && x.outcome.kind !== 'done');
  const open = bad?.outcome?.kind === 'pending';
  const go = async () => {
    setAsk(false);
    if (!trusted) {
      const relDir = relDirOf(row);
      if (relDir === null || !canTrust(row)) return;
      const r = await trust.run({ ...at, dir: row.id, rootDir: row.rootDir, relDir, trusted: true, verify: row.trust === 'untrusted' });
      if (r.outcome !== 'done') return;
    }
    await turn.run({ ...at, name: row.name, disabled: false });
  };
  if (row.state === 'on' && trusted) return <SkillStatusPill row={row} />;
  return (
    <>
      {!open && <Button variant="secondary" size="sm" busy={busy} onPress={() => setAsk(true)}>{t('use.go')}</Button>}
      {bad && (
        <div className={s.wide}>
          <Outcome variant="block" outcome={bad.outcome} error={refusal(bad.outcome)} onCheck={open ? bad.check : undefined} detail={bad === turn && trusted && !open ? t('use.half') : undefined}
            actions={<TextButton onPress={onOpen}>{tl('hub.openIt')}</TextButton>} />
        </div>
      )}
      <ConfirmDialog sign="book"
        overlayId="ai-skill-import-use"
        isOpen={ask}
        onOpenChange={setAsk}
        title={t('use.title', { name: row.name })}
        body={row.commands.length > 0
          ? <Stack gap={3}><p>{t('use.bodyRuns', { name })}</p><CodeBlock label={tl('hub.commandsLabel')} code={row.commands.join('\n')} wrap lang="shell" /></Stack>
          : t('use.body', { name })}
        confirmLabel={t('use.go')}
        onConfirm={() => void go()}
      />
    </>
  );
}

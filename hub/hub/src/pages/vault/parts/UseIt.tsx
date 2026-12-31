// "Read it by name": the line a program or a terminal reads one entry with. It carries the entry's name, never its value.
// One line at a time: the switch in the head says for where.
import { CodeBlock, SegmentedControl, cliCommand, currentPlatformHosts, maskId, useStrings } from '@kit';
import { Area } from '@kit/look';
import { useState } from 'react';
import { GLOBAL, type Partition } from '../logic';
import strings from '../strings.en.json';

type Where = 'terminal' | 'program';

export function UseIt({ name, partition }: { name: string; partition: Partition }) {
  const t = useStrings(strings);
  const [where, setWhere] = useState<Where>('terminal');
  const hosts = currentPlatformHosts();
  // A realm's id shows masked, as everywhere; Copy gives it whole.
  const lines = (id: string): Record<Where, string> =>
    partition === GLOBAL
      ? { terminal: cliCommand(`vault get ${name}`, hosts), program: `await hoody.api.vault.get('${name}')` }
      : { terminal: cliCommand(`--realm ${id} vault get ${name}`, hosts), program: `await hoody.api.vault.get('${name}', { realm_id: '${id}' })` };
  return (
    <Area
      sign="terminal"
      title={t('use.title', { name })}
      note={partition === GLOBAL ? undefined : t('use.whole')}
      action={
        <SegmentedControl<Where>
          label={t('use.where')}
          items={[{ id: 'terminal', label: t('use.inTerminal') }, { id: 'program', label: t('use.inProgram') }]}
          value={where}
          onChange={setWhere}
        />
      }
    >
      <CodeBlock wrap lang={where === 'terminal' ? 'shell' : 'ts'} code={lines(maskId(partition))[where]} fullText={lines(partition)[where]} copyLabel={t(where === 'terminal' ? 'use.copyTerminal' : 'use.copyProgram')} />
    </Area>
  );
}

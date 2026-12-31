// The body of the top bar's Connect window (shell/bar/ConnectPart.tsx loads it when the window opens): pick what one uses, then its
// two or three steps, each with one thing to copy or one button. No key is made or shown here: that is the Keys page's. The last row
// is the other direction: one's own GitHub account for the agents, which the AI settings hold.
import { computerSel } from '@core';
import { CodeBlock, FreePlanAvailability, Icon, LinkButton, RowNote, Stack, noServerYet, usePageLink, useServerStep, useStrings } from '@kit';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { ToolSign } from '@kit/look/ToolSign';
import { links as aiLinks } from '../../ai/links';
import { links as keys } from '../../keys/links';
import { useGuideFacts } from '../data';
import type { GuideFacts } from '../logic';
import guide from '../strings.en.json';
import { DoorLines } from '../parts/DoorPanel';
import { DOOR, TOOLS, quickSteps, readTool, saveTool, type QuickStep, type ToolId } from './quick.pure';
import strings from './strings.en.json';
import s from './quick.module.css';

/** `onTool` is told which tool is picked, the first one too: the window's head shows it. */
export default function Quick({ close, onTool }: { close: () => void; onTool?: (tool: ToolId) => void }) {
  const t = useStrings(strings);
  const { data: facts } = useGuideFacts();
  const [tool, setTool] = useState<ToolId>(readTool);
  const name = useId();
  const ai = usePageLink('ai');
  // The key and the tools work without a computer; what they lead to needs one.
  const noServer = noServerYet(useServerStep()?.mode);
  useEffect(() => { onTool?.(tool); }, [onTool, tool]);
  const pick = (id: ToolId) => {
    setTool(id);
    saveTool(id);
  };
  return (
    <div className={s.quick}>
      <div role="radiogroup" aria-label={t('tools')} className={s.tools}>
        {TOOLS.map((id) => (
          <label key={id} className={s.tool}>
            <input type="radio" name={name} value={id} checked={id === tool} onChange={() => pick(id)} />
            <ToolSign tool={id} />
            <span>{t(`tool.${id}`)}</span>
          </label>
        ))}
      </div>
      {noServer && <Stack gap={1}>
        <RowNote>{t('noServer')}</RowNote>
        <FreePlanAvailability compact onFollow={close} />
      </Stack>}
      <ol className={s.steps} aria-label={t('steps', { tool: t(`tool.${tool}`) })}>
        {quickSteps(tool, facts).map((step, i) => <Step key={`${tool}:${step.id}`} at={i + 1} step={step} tool={tool} facts={facts} close={close} />)}
      </ol>
      {ai && (
        <div className={s.own}>
          <Icon name="github" size="lg" />
          <div className={s.words}>
            <h3>{t('github')}</h3>
            <p>{t('github.note')}</p>
          </div>
          <LinkButton size="sm" href={aiLinks.connections} onPress={close}>{t('github.do')}</LinkButton>
        </div>
      )}
    </div>
  );
}

function Step({ at, step, tool, facts, close }: { at: number; step: QuickStep; tool: ToolId; facts: GuideFacts | undefined; close: () => void }) {
  const t = useStrings(strings);
  const g = useStrings(guide);
  const keysHere = usePageLink('keys');
  const c = facts?.computer;
  const name = c?.name ?? '';
  let title: string;
  let note: string | undefined;
  let body: ReactNode;
  if (step.is === 'key') {
    title = t('key');
    note = t('key.note');
    body = <>
      {keysHere && <LinkButton size="sm" href={keys.create} onPress={close}>{t('key.do')}</LinkButton>}
      <p className={s.then}>{t('key.then')}</p>
      <CodeBlock lines={[{ code: ['export HOODY_TOKEN=', { placeholder: g('build.yourKey') }] }]} label={t('key.line')} placeholderReason={t('key.first')} lang="shell" />
    </>;
  } else if (step.is === 'sshKey') {
    title = t('sshKey', { name });
    note = t('sshKey.note');
    body = keysHere && c && <LinkButton size="sm" href={keys.sshOf(computerSel(c))} onPress={close}>{t('sshKey.do')}</LinkButton>;
  } else if (step.is === 'follow') {
    title = t('follow');
    note = t('follow.note');
  } else if (step.is === 'prompt') {
    title = t('prompt');
    body = <CodeBlock lines={[{ code: g('skills.prompt') }]} lang="plain" // reason: a question for the agent, not code
    />;
  } else {
    const words = wordsOf(step, tool, t, name);
    title = words.title;
    note = step.cap === 'sshComputer' && c && c.state !== 'running' ? t('sshComputer.off', { name }) : words.note;
    body = <DoorLines door={DOOR[tool]} label={title} lines={[step.line]} facts={facts} />;
  }
  return (
    <li className={s.step}>
      <span className={s.number} aria-hidden="true">{at}</span>
      <div className={s.words}>
        <h3>{title}</h3>
        {note && <p>{note}</p>}
        {body}
      </div>
    </li>
  );
}

type T = ReturnType<typeof useStrings<typeof strings>>;

function wordsOf(step: Extract<QuickStep, { is: 'line' }>, tool: ToolId, t: T, name: string): { title: string; note?: string } {
  switch (step.cap) {
    case 'sdkSkill': return { title: t('skill'), note: t('skill.note') };
    case 'paste': return { title: t('paste'), note: t('paste.note') };
    case 'install': return { title: t(tool === 'sdk' ? 'install.sdk' : 'install.cli') };
    case 'signIn': return { title: t('signIn'), note: t('signIn.note') };
    case 'openAgent': return { title: t('openAgent', { name }) };
    case 'connect': return { title: name ? t('connect', { name }) : t('connect.none') };
    case 'callApi': return { title: t('callApi') };
    case 'sshComputer': return { title: t('sshComputer', { name }) };
    case 'sshHoody': return { title: t('sshHoody'), note: t('sshHoody.note') };
    default: return { title: t('list') };
  }
}

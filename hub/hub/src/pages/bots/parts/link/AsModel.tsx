// "As a model": the Bot in an app that asks for a model. Two equal cards, one for each kind of address, each value with its own Copy;
// the key they share; the finished settings for the apps this was tried with; and what the app can't do with it. Shown without
// `onNewKey` where a key was just made (KeyShare): then only the two cards.
import { Button, CodeBlock, CopyField, Disclosure, ProviderMark, RowNote, SegmentedControl, Stack, StepList, TextButton, useStrings } from '@kit';
import { useState } from 'react';
import strings from '../../strings.en.json';
import { FACTS_IN_CELL } from '../RowFacts';
import { appFile, type AppFile, MODEL_APPS, MODEL_DOORS, modelBase, type ModelApp } from './asModel';
import s from './AsModel.module.css';
import words from './asModel.strings.en.json';

export function ModelCards({ url, model }: { url: string; model: string }) {
  const t = useStrings(strings);
  const w = useStrings(words);
  return (
    <div className={s.model}>
      <div className={s.pair}>
        {MODEL_DOORS.map((d) => {
          const kind = t(`addr.kind.${d}`);
          return (
            <section key={d} className={s.card} aria-label={kind} data-model-door={d}>
              <Stack gap={3}>
                <h4>{FACTS_IN_CELL && <ProviderMark id={d} name={kind} />}{kind}</h4>
                <CopyField label={w('base')} value={modelBase(url, d)} plain published /* whole on a phone too: only its end tells the two apart */ copyName={w('copyBase', { kind })} description={w(`${d}.hint`)} />
                <CopyField label={w('model')} value={model} plain copyName={w('copyModel', { kind })} />
                <RowNote>{w('for', { apps: MODEL_APPS.filter((a) => a.door === d).map((a) => a.name).join(', ') })}</RowNote>
              </Stack>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** A long file shows its start; Copy always takes the whole. */
const SHOWN = 10;
function AppSettings({ file, name }: { file: AppFile; name: string }) {
  const w = useStrings(words);
  const [all, setAll] = useState(false);
  const lines = file.code.split('\n');
  const long = lines.length > SHOWN + 2;
  return (
    <CodeBlock header={file.file ? w('file', { file: file.file }) : w('terminal')} label={name} copyLabel={w('copyFile', { app: name })} code={long && !all ? lines.slice(0, SHOWN).join('\n') : file.code} fullText={file.code} lang={file.lang}
      footer={long ? <TextButton aria-expanded={all} onPress={() => setAll((v) => !v)}>{w(all ? 'less' : 'all')}</TextButton> : undefined} />
  );
}

export function AsModel({ url, model, botName, onNewKey, newKeyOff }: { url: string; model: string; botName: string; onNewKey: () => void; /** Why no further key can be made. */ newKeyOff?: string | undefined }) {
  const w = useStrings(words);
  const [app, setApp] = useState<ModelApp>('opencode');
  const chosen = MODEL_APPS.find((a) => a.id === app)!;
  const file = app === 'webui' ? null : appFile(app, url, model, botName);
  return (
    <Stack gap={4}>
      <p className={s.lead}>{w('lead')}</p>
      <ModelCards url={url} model={model} />
      <div className={s.key}>
        <div>
          <h4>{w('key')}</h4>
          <p>{w('key.say')}</p>
        </div>
        <Button size="sm" iconEnd="plus" chip={false} onPress={onNewKey} {...(newKeyOff ? { isDisabled: true, disabledReason: newKeyOff } : {})}>{w('key.newFor')}</Button>
      </div>
      <Stack gap={2}>
        <SegmentedControl<ModelApp> fit="content" showLabel label={w('app')} items={MODEL_APPS.map((a) => ({ id: a.id, label: a.name, ...(a.icon ? { icon: a.icon } : {}) }))} value={app} onChange={setApp} />
        {file ? (
          <>
            <AppSettings key={app} file={file} name={chosen.name} />
            <RowNote>{app === 'hermes' ? w('key.hermes') : w('keyName')}{app === 'codex' ? ` ${w('start.codex')}` : ''}{app === 'codex' || app === 'claude' ? ` ${w('warns')}` : ''}</RowNote>
          </>
        ) : (
          <StepList label={w('webui.steps')} groups={[{ items: [{ text: w('webui.1') }, { text: w('webui.2') }, { text: w('webui.3') }, { text: w('webui.4'), note: w('webui.4.why') }, { text: w('webui.5', { model }) }] }]} />
        )}
      </Stack>
      <Disclosure title={w('limits')} level={4}>
        <ul className={s.facts}>
          {(['own', 'one', 'stream', 'files', 'wait'] as const).map((k) => <li key={k}>{w(`limits.${k}`)}</li>)}
        </ul>
      </Disclosure>
    </Stack>
  );
}

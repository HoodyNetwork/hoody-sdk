// RowSetup: what connects a provider's row of a form's model list, right under that row, as Claude's sign-in stands under
// Claude's: the ChatGPT or Grok sign-in, or the field for the person's key. The steps are ProviderSetup's own (the same sends, the
// same rules for a key and for an answer that never came); this part only puts one of them in the row and says when the
// provider can answer.
//
// Contract:
//   - A sign-in starts on the press that chose the row (`started`), or on its own button: a form that came back with the row
//     chosen starts nothing. Grok's always waits for its own button, under the line that says what xAI decides.
//   - Once the key is saved or the sign-in is done, the computer's models are read again (one attempt of the caller's
//     catalogue). `onReady` gets the model to use: the row's own when it is ready, else the provider's first ready one.
//   - While a key is being saved, or may have been saved, `onLock` says so: the caller keeps the row.
import { alive, capture, providers, type Target } from '@core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { Row, Stack } from '../layouts/Stack';
import { Spinner } from '../states/Spinner';
import { StatusLine } from '../states/StatusLine';
import { useStrings } from '../strings';
import grokStrings from './Grok.strings.en.json';
import { ChatGptSetup, GrokSetup, KeySetup } from './ProviderSetup';
import { readyOf, type RowConnect } from './planRows';
import type { AttemptResult, ModelCatalogue } from './useModelCatalogue';
import strings from './ModelPick.strings.en.json';
import s from './PlanSignIn.module.css';

export interface RowSetupProps {
  /** What the row needs (planRows FormRow.connect). */
  connect: Omit<RowConnect, 'any'>;
  /** The row's model. */
  spec: string;
  /** The caller's own reads: the models are read again through it. */
  catalogue: ModelCatalogue;
  target: Target;
  /** The computer's name. */
  computer: string;
  /** The person pressed this row in this form: a sign-in starts at once. */
  started: boolean;
  /** The provider can answer: the model to use. Called once each time. */
  onReady: (spec: string) => void;
  onLock?: (locked: boolean) => void;
  /** Connected; the models are being read. The read that says so also takes the row's need away, so a caller that draws this part by that
   *  need keeps it until `onReady`. */
  onConnected?: () => void;
  /** The caller's list takes no press now: no sign-in is started either. One that is on goes on. */
  isDisabled?: boolean;
}

/** One RowSetup is one provider on one computer: the caller gives it a `key` of the two. */
export function RowSetup({ connect, spec, catalogue, target, computer, started, onReady, onLock, onConnected, isDisabled }: RowSetupProps) {
  const t = useStrings(strings);
  const kt = useStrings(grokStrings);
  const read = catalogue.evidence?.catalogue;
  // Whose key it is, as the agent names the provider.
  const name = (read?.state === 'ok' ? read.value.cat.byId[connect.provider]?.label : null) ?? connect.provider;
  const [locked, setLocked] = useState(false);
  const here = `${target.project.id}|${target.container.id}|${target.container.server_name ?? ''}`;
  const up = useRef(true);
  useEffect(() => {
    up.current = true;
    return () => { up.current = false; };
  }, []);
  const { api, env } = useMemo(() => {
    const ctx = capture(target);
    return { api: providers.providersApi(target, { ctx }), env: providers.browserEnv(() => up.current && alive(ctx)) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `here` is the target's identity
  }, [here]);
  const grok = connect.provider === providers.XAI;
  const asks = grok ? 'sign' : 'ask';
  const [way, setWay] = useState<'ask' | 'sign' | 'key'>(connect.how === 'key' ? 'key' : started ? 'sign' : asks);
  // Create, pressed while the sign-in stands there unstarted, is the press that starts it.
  useEffect(() => {
    if (started) setWay((w) => (w === 'ask' ? 'sign' : w));
  }, [started]);
  /** Connections finished here: each has the models read again. */
  const [round, setRound] = useState(0);
  const signedIn = useRef(false);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const cat = useRef(catalogue);
  cat.current = catalogue;
  const told = useRef(onReady);
  told.current = onReady;
  useEffect(() => {
    if (round === 0) return;
    const a = cat.current.attempt({ provider: connect.provider, spec, signedIn: signedIn.current, intent: 'choose', onSettle: setResult });
    return () => a.end();
  }, [round]); // eslint-disable-line react-hooks/exhaustive-deps -- one attempt per connection
  // Judged on the evidence that settled it: the row's own model, else one that this account can use.
  const use = result?.kind === 'chosen' || result?.kind === 'not_yet' ? readyOf(catalogue.evidence, connect.provider, spec) : null;
  useEffect(() => {
    if (use !== null) told.current(use);
  }, [use]);

  const connected = (result?: { how: string }) => {
    signedIn.current = result?.how === 'signin';
    setResult({ kind: 'checking' });
    setRound((n) => n + 1);
    onConnected?.();
  };
  if (round > 0 && result?.kind !== 'still_needs') {
    const reading = !result || result.kind === 'checking' || use !== null;
    return reading ? (
      <div className={s.now}>
        <Spinner />
        <StatusLine>{t('row.reading')}</StatusLine>
      </div>
    ) : (
      <Stack gap={2}>
        <p className={s.line}>{t(result.kind === 'none_ready' ? 'row.noneReady' : 'row.unread', { name, computer })}</p>
        <Row>
          <Button variant="primary" size="sm" busy={catalogue.reading} onPress={() => connected()}>{t('row.look')}</Button>
        </Row>
      </Stack>
    );
  }
  return (
    <Stack gap={2}>
      {result?.kind === 'still_needs' && <p className={s.line}>{t('row.stillNeeds', { name })}</p>}
      {way === 'ask' ? (
        <Row>
          <Button variant="primary" size="sm" isDisabled={isDisabled} onPress={() => setWay('sign')}>{t('row.sign')}</Button>
        </Row>
      ) : way === 'sign' && grok ? (
        <GrokSetup key={round} api={api} env={env} isDisabled={isDisabled} onConnected={connected} />
      ) : way === 'sign' ? (
        <ChatGptSetup key={round} api={api} env={env} providerId={connect.provider} providerLabel={name} onConnected={connected} onBack={() => setWay('ask')} />
      ) : (
        <KeySetup key={round} api={api} env={env} providerId={connect.provider} providerLabel={name} computer={computer} at={{ project: target.project.id, computer: target.container.id }} onConnected={connected}
          keyNote={read?.state === 'ok' ? providers.keyNote(read.value.cat, connect.provider) : undefined}
          onLock={(l) => {
            setLocked(l);
            onLock?.(l);
          }}
        />
      )}
      {connect.how === 'signin' && !locked && <Row><TextButton onPress={() => setWay(way === 'key' ? asks : 'key')}>{way !== 'key' ? t('row.keyInstead') : grok ? kt('signInstead') : t('row.signInstead')}</TextButton></Row>}
    </Stack>
  );
}

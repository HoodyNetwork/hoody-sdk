// Change with AI / Ask the AI to fix it: describe the change, read what the assistant proposes (what changes, what is
// worth knowing, the checker's verdict), then put it in the editor. Nothing is saved from here: the proposal
// becomes the editor's text and goes through the same check and Save as a hand edit.
// Known secrets in the code are masked before anything is sent and restored byte for byte in the answer.
import { Button, CodeBlock, Drawer, IconButton, InfoTip, LeaveGuard, PixelSign, EmptyState, Facts, FormSection, ItemList, ProblemList, Section, Stack, SubSection, TextField, Verdict, VerdictMark, scrubSecrets, useStrings } from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { WriterModel, useWriterModel } from './WriterModel';
import { useScriptsTarget, useValidate } from '../data';
import { changesOf, diff, extract, folderOf, saidOf, verdictOf, type Verdict as CheckVerdict } from '../logic';
import { detectLiterals, mask, scrubAll, unmask } from '../secrets';
import strings from '../strings.en.json';
import type { CompScripts, Failure, ScriptItem } from '../types';
import { ChangeBanner } from './Bits';
import { askNoteKey, askNoteVars, useAsk, type AskResult } from './useAsk';
import { AgentSignIn, useAgentSignIn } from './AgentSignIn';
import s from './parts.module.css';
import b from './Bench.module.css';

export interface AiDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  item: ScriptItem;
  comp: CompScripts;
  /** The editor text now (the caller key is not in it). */
  current: string | null;
  /** The last read of the file failed: the text, if any, is from an earlier read (a failed refetch keeps it), so an empty one
   *  is not known to be the file's. */
  readFailed?: boolean;
  failure: Failure | undefined;
  /** false while the editor cannot take a new text (a save or a read is out, or a change is held): Use it is off. */
  canUse?: boolean;
  onUse: (code: string) => void;
  /** On the bench: drawn in place under the code, not as a drawer over it. Folded keeps the words and the proposal. */
  inline?: { folded: boolean; onFold: (folded: boolean) => void; /** Its button is the one main action now (no change waits for Save). */ lead: boolean };
  /** Told whether words, an ask being sent or a proposal stand here that leaving would lose (the same function between renders). */
  onUnsaved?: (on: boolean) => void;
}

interface Proposal {
  code: string;
  summary: string;
  warn: 'vanished' | 'duplicated' | null;
  /** The script the proposal was asked against (the asked text, secrets put back): once the editor holds another text, it is
   *  not this proposal's script any more, and Use this change is off. */
  base: string;
}

/** Ask the assistant for a script change and show the proposal for review. */
export function AiDrawer({ isOpen, onClose, item, comp, current, readFailed = false, failure, canUse = true, onUse, inline, onUnsaved }: AiDrawerProps) {
  const t = useStrings(strings);
  const validate = useValidate();
  // A closed drawer is away from the place: an answer that comes in meanwhile is not claimed (it stays stored for the next view).
  const ask = useAsk(`${comp.id}\u0000${item.path}${isOpen ? '' : '\u0000closed'}`, comp, item.path);
  const target = useScriptsTarget();
  const [failureCode, setFailureCode] = useState<string>();
  const [text, setText] = useState('');
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [verdict, setVerdict] = useState<CheckVerdict | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // The agent's words when it answered without code: shown under that note, gone with the next Send.
  const [said, setSaid] = useState('');
  // Which proposal's review is current: a verdict that comes back for an older proposal (or after the drawer closed) is not shown.
  const seq = useRef(0);
  // The words the drawer put in itself (a fix's prefill): closing over them untouched loses nothing.
  const prefill = useRef('');
  const failing = item.status === 'failing';
  // Send signs the agent in first when it is signed out and the box is ticked; the ask goes after the proof.
  // The drawer's open lifetime is the sign-in's view: closing it drops a pending ask and the next opening starts ticked.
  const signIn = useAgentSignIn(comp, () => void sendNow(), isOpen ? 'open' : 'closed');
  const model = useWriterModel(isOpen && target?.container.id === comp.id ? target : null, comp.agentRealm, comp.name, signIn.busy || ask.busy || ask.locked);

  const secrets = useMemo(() => (current ? detectLiterals(current) : []), [current]);
  // The error may repeat a secret of the code: what is recognised is hidden before it fills the box.
  const error = useMemo(() => (failure?.error ? scrubAll(scrubSecrets(failure.error), secrets) : ''), [failure?.error, secrets]);

  // A fix starts from what failed; the words are the person's to change.
  useEffect(() => {
    if (!isOpen) {
      setFailureCode(undefined);
      seq.current++;
      setProposal(null);
      setVerdict(null);
      setNote(null);
      setSaid('');
      setText('');
      return;
    }
    const fill = failing && error ? t('ai.fixPrefill', { error }) : '';
    setText((prev) => {
      if (prev && prev !== prefill.current) return prev;
      prefill.current = fill;
      return fill;
    });
  }, [isOpen, failing, error, t]);

  // The answer becomes a proposal (reviewed before it can be used); anything else says why nothing was proposed.
  // `token` is the drawer's sequence when the ask began: an answer that comes in after the drawer closed or another ask began is
  // not put in front of the person. The hidden values it is put back with come with the answer (`r.values`), as the writer holds
  // them for that very ask in memory (deleted when the ask ends): an answer of an ask this tab holds none for (another tab's, one
  // from before a reload) cannot be put back together, so it is not applied, and it says so.
  const take = async (r: AskResult | null, token: number) => {
    if (!r) return;
    if (seq.current !== token) {
      if (r.outcome === 'done') setNote(t('ai.err.reopened'));
      return;
    }
    if (r.outcome !== 'done' || r.reply === undefined) {
      if (!r.banner && (r.outcome === 'failed' || r.outcome === 'not_sent')) setNote(t(askNoteKey(r.code), askNoteVars(r.code)));
      return;
    }
    const m = r.values as ReturnType<typeof mask> | undefined;
    if (!m || 'error' in m) return setNote(t('ai.err.reopened'));
    const x = extract(r.reply, false, secrets);
    if ('error' in x) {
      setSaid(saidOf(r.reply, [...secrets, ...m.map.map((e) => e.value)]));
      return setNote(t(`ai.err.${x.error}` as never));
    }
    const u = unmask(x.code, m.map);
    if (u.unknown.length > 0) return setNote(t('ai.err.unknown'));
    const mine = ++seq.current;
    setProposal({ code: u.text, summary: x.summary, warn: u.vanished.length ? 'vanished' : u.duplicated.length ? 'duplicated' : null, base: unmask(m.text, m.map).text });
    const v = await validate.mutateAsync({ code: u.text, exec: folderOf(item.path) }).catch(() => null);
    if (seq.current === mine) setVerdict(verdictOf(v?.data ?? null));
  };

  const pressedModel = useRef(model.pick);
  const send = () => {
    if (!current || !text.trim()) return;
    model.request((now) => { pressedModel.current = now.pick; void signIn.press(); });
  };
  const sendNow = async () => {
    if (!current || !text.trim()) return;
    const token = ++seq.current;
    setProposal(null);
    setVerdict(null);
    setNote(null);
    setSaid('');
    const m = mask(current, secrets);
    if ('error' in m) return setNote(t('ai.err.placeholder'));
    const prompt = `${text.trim()}\n\n${t('ai.codeIntro')}\n\`\`\`ts\n${m.text}\n\`\`\``;
    setFailureCode(undefined);
    const r = await ask.ask(prompt, m, pressedModel.current);
    // A press that found another ask out at its place continued that one and sent nothing of its own: the answer that comes in is
    // of that ask, not of this prompt, so it is not put in front of the person as the answer to it.
    if (r?.joined) {
      if (seq.current === token) {
        if (r.outcome === 'done') setNote(t('ai.err.joined'));
        else if (!r.banner && (r.outcome === 'failed' || r.outcome === 'not_sent')) setNote(t(askNoteKey(r.code), askNoteVars(r.code)));
      }
      return;
    }
    await take(r, token);
  };
  const checkAsk = async () => {
    const token = seq.current;
    const r = await ask.check();
    if (seq.current === token) setFailureCode(r?.code);
    await take(r, token);
  };

  const changes = useMemo(() => (proposal && current ? changesOf(current, proposal.code) : []), [proposal, current]);
  const d = useMemo(() => (proposal && current ? diff(current, proposal.code) : null), [proposal, current]);
  const stat = d && !('tooBig' in d) ? d : null;
  const usable = proposal !== null && verdict?.verdict === 'ready' && proposal.warn === null && current === proposal.base;
  // Use this change waits while another ask is on its way (a repeat Send, its sign-in first, or another tab's ask here): the
  // proposal on screen may be replaced by what comes back.
  const useOff = !usable || !canUse || ask.busy || ask.locked || signIn.busy;
  // Why Send cannot go now, in this panel's words (empty when it can): the sign-in box's Try again says it.
  const blocked = current === null || (readFailed && !current) ? t('retryWhy.loading') : !current ? t('retryWhy.code') : !text.trim() ? t('retryWhy.words') : ask.locked ? t('retryWhy.asking') : '';
  const sendOff = !current || !text.trim() || ask.locked || signIn.busy || !signIn.canPress;
  const sendButton = (variant: 'primary' | 'secondary') => (
    <Button key="send" variant={variant} icon="sparkle" busy={ask.busy || signIn.busy} isDisabled={sendOff} onPress={() => void send()}>
      {t('ai.send')}
    </Button>
  );

  const dirty = proposal !== null || (text.trim() !== '' && text !== prefill.current);
  const notSaved = (isOpen && dirty) || ask.busy;
  useEffect(() => { onUnsaved?.(notSaved); return () => onUnsaved?.(false); }, [onUnsaved, notSaved]);
  const useButton = (
    <Button
      key="use"
      variant="primary"
      icon="check"
      isDisabled={useOff}
      onPress={() => {
        if (useOff || !proposal) return;
        onUse(proposal.code);
        onClose();
      }}
    >
      {t('ai.use')}
    </Button>
  );
  const stopButton = <Button key="stop" variant="ghost" onPress={() => void ask.stop()}>{t('ai.stop')}</Button>;
  const result = (
    <>
        <ChangeBanner out={ask.out} what="ask" onDismiss={ask.settle} onCheck={checkAsk} onForce={ask.force} />
        {note ? <p className={s.hint} role="status">{note}{/* one-line live hint */}</p> : null}
        {note && said ? <Facts layout="plain" columns={1} items={[{ label: t('test.answer'), value: <bdi>{said}</bdi> }]} /> : null}
        {proposal ? (
          <Section title={t('ai.proposal')} description={proposal.summary || undefined}>
            <Stack gap={3}>
              {/* The checker's word on this proposal, one plate: ready, a fix needed, still checking, or no answer. */}
              <Verdict label={t('review.title')}>
                {verdict === null ? t('ai.checking') : verdict.verdict === 'ready' ? t('review.ready') : verdict.verdict === 'needs_fix' ? <VerdictMark tone="danger">{t('review.needsFix')}</VerdictMark> : t('ai.unchecked')}
              </Verdict>
              {stat ? <span className={s.faint}>{t('code.diffStat', { added: stat.added, removed: stat.removed })}</span> : null}
              {proposal.warn ? <p className={s.hint} role="alert">{t(`ai.warn.${proposal.warn}` as never)}{/* one-line warning beside the proposal */}</p> : null}
              {verdict?.verdict === 'needs_fix' && verdict.errors.length > 0 ? (
                <ProblemList label={t('ai.problems')} problems={verdict.errors.map((e, i) => ({ id: String(i), line: e.line ?? null, message: e.message }))} />
              ) : null}
              {changes.length > 0 ? (
                <SubSection title={t('code.worthKnowing')} state={{ kind: 'ready' }}>
                  <ItemList label={t('code.worthKnowing')} items={changes.map((c) => ({ id: c.code, title: t(`change.${c.code}` as never, { detail: c.detail ?? '' }) }))} />
                </SubSection>
              ) : null}
              {stat ? (
                <CodeBlock
                  wrap
                  lang="diff"
                  diffOf="ts"
                  label={t('ai.diff')}
                  code={stat.ops
                    .filter((o) => o.t !== ' ')
                    .slice(0, 80)
                    .map((o) => `${o.t} ${o.line}`)
                    .join('\n')}
                />
              ) : null}
            </Stack>
          </Section>
        ) : !ask.busy && !note && !inline ? (
          <EmptyState size="sm" icon="sparkle" title={t('ai.empty')} body={t('ai.emptyBody')} />
        ) : null}
    </>
  );

  // The bench: the same ask under the code. Closing over words or a proposal only folds it, so nothing is lost by it.
  if (inline) {
    if (!isOpen) return null;
    return (
      <section className={b.assistant} aria-label={t('ai.title')} hidden={inline.folded}>
        <LeaveGuard active={dirty} params={['sel']} />
        <div className={b.assistantHead}>
          <PixelSign name="bot" />
          <strong>{t(failing ? 'ai.titleFix' : 'ai.title')}</strong>
          <InfoTip subject={t('ai.title')} text={t('ai.sub', { name: item.name })} />
          <span className={b.free} />
          <IconButton icon="chevron-down" size="sm" label={t('ai.close')} onPress={() => (dirty || ask.busy || ask.locked ? inline.onFold(true) : onClose())} />
        </div>
        <div className={b.assistantBody}>
          <Stack gap={3}>
            <TextField label={t('ai.ask')} description={secrets.length > 0 ? t('ai.masked', { count: secrets.length }) : t('ai.askBody')} value={text} onChange={setText} multiline rows={2} />
            <WriterModel model={model} code={ask.out?.code ?? failureCode} />
            <AgentSignIn comp={comp} state={{ ...signIn, press: async () => send() }} button={t('ai.send')} myself={false} blocked={blocked} />
            {result}
          </Stack>
        </div>
        <div className={b.assistantFoot}>
          {ask.busy ? stopButton : null}
          {/* Close only folds it over a proposal; this lets it go. Never over typed words alone: one press would lose them. */}
          {proposal && !ask.busy && !ask.locked ? <Button key="discard" variant="ghost" onPress={onClose}>{t('magic.discard')}</Button> : null}
          {sendButton(inline.lead && !proposal ? 'primary' : 'secondary')}
          {proposal ? useButton : null}
        </div>
      </section>
    );
  }

  return (
    <Drawer sign="scripts" resizeKey="scripts-ai-drawer" overlayId="scripts-ai"
      isOpen={isOpen}
      onOpenChange={(o) => !o && onClose()}
      title={t(failing ? 'ai.titleFix' : 'ai.title')}
      subtitle={t('ai.sub', { name: item.name })}
      size="lg"
      height={proposal ? 'full' : 'fit'}
      dirty={dirty}
      // Not `tab`: Use this change opens the Code tab itself.
      guardParams={['sel']}
      // One primary per state: Send until there is a proposal, then Use this change (Send stays as the way to ask again).
      // Close is the kit's Cancel, so it asks first over unsent words, as × and Esc do.
      cancel={t('ai.close')}
      primary={proposal ? useButton : sendButton('primary')}
      secondary={ask.busy ? stopButton : proposal ? sendButton('secondary') : undefined}
    >
      <Stack gap={4}>
        <FormSection label={t('ai.ask')}>
          <TextField label={t('ai.ask')} description={secrets.length > 0 ? t('ai.masked', { count: secrets.length }) : t('ai.askBody')} value={text} onChange={setText} multiline rows={4} />
          <WriterModel model={model} code={ask.out?.code ?? failureCode} />
          <AgentSignIn comp={comp} state={{ ...signIn, press: async () => send() }} button={t('ai.send')} myself={false} blocked={blocked} />
        </FormSection>
        {result}
      </Stack>
    </Drawer>
  );
}

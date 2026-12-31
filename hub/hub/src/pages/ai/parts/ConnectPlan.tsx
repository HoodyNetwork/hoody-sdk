// ConnectPlan: "Use your account" for Claude and Google in the connect drawer, one step at a time.
//
//   1. Only where its program is missing: one button installs it, and the sign-in follows by itself.
//   2. The sign-in: the page to open and one field for the code (kit PlanSignIn, the same one a new chat and a new Bot use).
//   3. Signed in: the account's own rows (ClaudePlanStep): whether new chats use it, what is left of the plan, sign out.
//
// Contract:
//   - The sequence is core's one job (core/plan/job.ts), never this step's: closed and opened again it is found where it stands. While
//     it runs, or is done and the page's own read is not there yet, the job is what is drawn, so a finished step never shows again.
//   - Nothing is typed by drawing this. A press starts the job: the install or update here, PlanSignIn's own button, or the
//     choice of the account in the drawer (startsAtOnce).
//   - A command stands here to copy only when it is the one the Hub itself would type (installOf, claudeLoginOf, agyCommandsOf).
//   - What a read cannot say (no answer, an agent too old, no realm), and the copy of a sign-in that is on the computer already, stay
//     the account's own rows as they were.
import { plan, useCurrentComputer } from '@core';
import { Button, CopyField, Link, PlanSignIn, Row, RowNote, Stack, SubSection, TextButton, openOutside, startPlan, usePlanJob, usePlanStep, usePlanView, useStrings } from '@kit';
import { useState } from 'react';
import { PlanScreen } from '../../board/links';
import { scriptTerminal } from '../../scripts/links';
import type { AiModel } from './model';
import { ClaudePlanStep } from './Claude';
import strings from './ConnectPlan.strings.en.json';
import { useAi } from './ctx';

/** Anthropic's own page about Claude Code in other products: linked, never paraphrased. */
const CLAUDE_TERMS = 'https://code.claude.com/docs/en/legal-and-compliance';
/** Each maker's own page about installing its program: the way where the Hub has no line it knows to work on this computer. */
const HOW: Readonly<Record<plan.PlanMember, string>> = {
  claude: 'https://code.claude.com/docs/en/setup',
  antigravity: 'https://antigravity.google/docs/getting-started/?tab=cli',
};

const rowOf = (m: Pick<AiModel, 'claude' | 'antigravity'>, member: plan.PlanMember) => (member === plan.AGY ? m.antigravity : m.claude) ?? null;
/** The sign-in command the Hub would type, or null. */
const loginOf = (member: plan.PlanMember, hint: string | null): string | null => (member === plan.AGY ? plan.agyLink.agyCommandsOf(hint)?.login ?? null : plan.claudeLoginOf(hint));

/** The computer the sign-in runs on: the current one, with its address, when it is the one the page shows (the page's sample names only its id). */
function useSignInTarget(m: Pick<AiModel, 'target'>): AiModel['target'] {
  const now = useCurrentComputer();
  return m.target && now?.container.id === m.target.container.id ? now : m.target;
}
/** The job of an account in the drawer's realm; null while there is no realm or computer. */
export function usePlanOf(m: Pick<AiModel, 'target' | 'realm'>, member: plan.PlanMember) {
  const target = useSignInTarget(m);
  return usePlanJob(member, m.realm ? target : null, m.realm ?? '');
}

/** The question "account or key" is answered already: signed in, or its sequence is on its way. */
export const answered = (m: Pick<AiModel, 'claude' | 'antigravity'>, member: plan.PlanMember, job: plan.PlanJob | null): boolean =>
  rowOf(m, member)?.state === 'signed_in' || (job !== null && job.view().at !== 'idle');

/** Choosing the account goes straight to its sign-in: the program is there, nobody is signed in, and there is nothing else to choose
 *  (a sign-in that is on the computer already is offered first). */
export const startsAtOnce = (m: Pick<AiModel, 'claude' | 'antigravity'>, member: plan.PlanMember): boolean => {
  const cc = rowOf(m, member);
  return cc?.state === 'signed_out' && loginOf(member, cc.loginHint) !== null && !(member === plan.AGY && m.antigravity?.info?.importable === true);
};

export function ConnectPlan({ member }: { member: plan.PlanMember }) {
  const t = useStrings(strings);
  const { m, reload } = useAi();
  const agy = member === plan.AGY;
  const cc = rowOf(m, member);
  const state = cc?.state ?? null;
  const job = usePlanOf(m, member);
  const target = useSignInTarget(m);
  const can = state === 'signed_in' ? true : state === 'signed_out' || state === 'not_installed' ? false : null;
  const v = usePlanView(job, m.bundle.at > 0 ? { from: m.bundle.at, can } : null);
  const step = usePlanStep({ member, view: v, known: state === 'signed_in', models: true, read: reload });
  const [manual, setManual] = useState(false);
  const [copying, setCopying] = useState(false);
  const computer = m.computer?.name ?? '';
  const words = { computer, program: t(`program.${member}`) };

  const running = v !== null && v.at !== 'idle' && v.at !== 'done';
  const landing = v?.at === 'done' && state !== 'signed_in';
  const signIn = (
    <PlanSignIn member={member} target={target} realm={m.realm ?? ''} computer={computer} screen={PlanScreen} step={step} />
  );
  if (running || landing) return signIn;
  const missing = state === 'not_installed';
  const old = state === 'outdated' && !agy;
  if (copying || !job || !cc || !(missing || old || state === 'signed_out' || state === 'sign_in_unknown')) return <ClaudePlanStep agent={member} />;

  const terminal = scriptTerminal(m.target, m.computer?.id ?? '');
  const install = plan.installOf(member, cc.installHint);
  const command = missing ? install : old ? (install === null ? null : plan.UPDATE) : loginOf(member, cc.loginHint);
  const check = <Button size="sm" variant="secondary" onPress={reload}>{t('check')}</Button>;
  const own = manual && command !== null && (
    <Stack gap={2}>
      <RowNote>{t('myself.why', words)}</RowNote>
      <CopyField label={t('command')} value={command} />
      <Row gap={2} wrap>
        {terminal !== '' && <Button size="sm" variant="secondary" iconEnd="external" onPress={() => openOutside(terminal)}>{t('install.terminal')}</Button>}
        {check}
      </Row>
    </Stack>
  );
  const myself = command !== null && <TextButton onPress={() => setManual((x) => !x)}>{t('myself')}</TextButton>;
  if (missing || old) {
    return (
      <SubSection title={old ? t('update.title') : t('install.title', words)} description={old ? t('update.why', words) : t(`install.why.${member}`, words)}>
        {command === null ? (
          <>
            <RowNote>{t('install.byHand', words)}</RowNote>
            <Row gap={3} wrap align="center">
              {terminal !== '' && <Button variant="primary" iconEnd="external" onPress={() => openOutside(terminal)}>{t('install.terminal')}</Button>}
              {check}
            </Row>
            <Row><Link href={HOW[member]} variant="inline">{t('install.how', words)}</Link></Row>
          </>
        ) : (
          <>
            <Row gap={3} wrap align="center">
              <Button variant="primary" onPress={() => startPlan(job)}>{t(old ? 'update.go' : 'install.go', words)}</Button>
              <RowNote>{t('install.then')}</RowNote>
            </Row>
            <Row gap={4} wrap>
              {myself}
              {!agy && <Link href={CLAUDE_TERMS} variant="inline">{t('terms')}</Link>}
            </Row>
          </>
        )}
        {own}
      </SubSection>
    );
  }
  return (
    <Stack gap={3}>
      {signIn}
      <Row gap={4} wrap>
        {agy && m.antigravity?.info?.importable === true && <TextButton onPress={() => setCopying(true)}>{t('import', words)}</TextButton>}
        {myself}
      </Row>
      {own}
    </Stack>
  );
}

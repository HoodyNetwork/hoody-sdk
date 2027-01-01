// "Replace these rules": rules this page's choices can't hold are never changed piece by piece. The person picks one of the
// choices instead, sees who can open what before and after, and confirms. Used by a computer's Permissions tab
// (AccessDrawer.tsx) and a project's access rules (ProjectRulesChange.tsx), which send the write themselves.
//
//   - ReplaceConfirm asks: both documents as the same rows, then what goes with the old one. A group's password or key is
//     never shown, only that it goes, by the group's name.
//   - KeptBand offers the old document back once the new one is there (access.kept.ts keeps it, in memory only), and
//     forgets it when the person says that the new rules work.
import { programName } from '@core';
import { Band, Button, AnatomySection, ConfirmDialog, type SectionState, Stack, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { maskUrl } from '../logic';
import strings from './AccessDrawer.strings.en.json';
import type { KeptRules } from './access.kept';
import { type AccessRules, rulesFrom } from './access.logic';
import type { SiteSources } from './access.sites';
import { WhoList } from './AccessSites';

/** The groups whose password, key or signed token's secret goes with the old rules. An address holds none, and neither do the
 *  people a group lets in by their Hoody account. */
export const secretGroups = (r: AccessRules): string[] =>
  r.groups.filter((g) => (g.ways ?? [g.kind]).some((k) => k === 'password' || k === 'token' || k === 'jwt')).map((g) => maskUrl(g.name));

/** A document as it will be written, read the way the page reads any other. */
const afterOf = (body: Record<string, unknown>): AccessRules | null => rulesFrom({ data: { ...body, file_version: 0 } });

/** Whether the API may refuse `r` once it is no longer the stored document: it checks a hook, a signed token's secret, the
 *  sign-ins of one group and a program's name more strictly than it once did, and spares only what is stored. The page can't
 *  tell which of them would pass. A project's hooks are not put back, so they count for a computer only. */
const mayRefuse = (r: AccessRules, project: boolean): boolean => (!project && r.hooks > 0)
  || r.groups.some((g) => g.kind === 'jwt' || g.kind === 'mixed')
  || r.grants.some((x) => x.programs.some((p) => programName(p.program) !== p.program));

/** Both lists are there whole: the document was read before the question. */
const READY: SectionState = { kind: 'ready' };

/** What replacing `before` asks about. `body`: the document to write (none: the project's rules are removed). */
export interface ReplaceAsk {
  before: AccessRules;
  body: Record<string, unknown> | null;
  /** What the new choice does, each a sentence: what shuts the person out comes first. */
  lines: readonly string[];
}

export function ReplaceConfirm({ ask, name, project, me, from, onClose, onConfirm }: {
  ask: ReplaceAsk | null;
  name: string;
  /** A project's document: its hooks never run, so none stops. */
  project: boolean;
  me: string | null;
  from?: SiteSources;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const t = useStrings(strings);
  const after = ask ? afterOf(ask.body ?? { groups: {}, permissions: {}, default: 'allow' }) : null;
  const lost = ask ? secretGroups(ask.before) : [];
  // A project's rules: its computers' own rules count as well.
  const more = { me, beside: project ? 'inherits' as const : 'no' as const, ...(from ? { from } : {}) };
  const does = ask ? [
    ...ask.lines,
    ...(lost.length ? [t('acc.rep.lost', { names: lost.join(', ') })] : []),
    ...(!project && ask.before.hooks > 0 ? [t('acc.rep.hooks')] : []),
    ...(ask.before.proxyOff ? [t('acc.rep.on')] : []),
    t('acc.rep.keep'),
    ...(mayRefuse(ask.before, project) ? [t('acc.rep.mayRefuse')] : []),
  ] : [];
  return (
    <ConfirmDialog sign="shield" overlayId="computers-access-replace"
      isOpen={ask !== null}
      onOpenChange={(o) => !o && onClose()}
      title={t('acc.rep.confirm', { name })}
      // First what can hurt: the person shut out, a password that goes. The two lists stand under them.
      consequences={does}
      confirmIcon="lock"
      confirmLabel={t('acc.rep.yes')}
      onConfirm={onConfirm}
    >
      {ask && after ? (
        <Stack gap={3}>
          <AnatomySection headingStyle="group" id="acc-rep-before" title={t('acc.rep.before')} state={READY}>
            <WhoList rules={ask.before} label={t('acc.rep.before')} when={ask.before.proxyOff ? 'off' : 'now'} {...more} />
          </AnatomySection>
          <AnatomySection headingStyle="group" id="acc-rep-after" title={t('acc.rep.after')} state={READY}>
            <WhoList rules={after} label={t('acc.rep.after')} {...more} />
          </AnatomySection>
        </Stack>
      ) : null}
    </ConfirmDialog>
  );
}

const broughtIntoView = new WeakSet<KeptRules>();

/** After a replacement: try the new rules, then keep them or put the old ones back. `changed`: somebody changed the new
 *  ones since, which putting back undoes too. */
export function KeptBand({ of, name, project = false, changed, isDisabled, error, onBack, onForget }: { of: KeptRules; name: string; /** The rules are a project's. */ project?: boolean; changed: boolean; isDisabled: boolean; /** Why they did not go back (`of.notBack`), while it is known. */ error?: unknown; onBack: () => void; onForget: () => void }) {
  const t = useStrings(strings);
  const [asking, setAsking] = useState(false);
  // The list of the old rules above the choices is gone once they are replaced, so a phone's page stands below this band:
  // it comes into view when it first appears, once per replacement, not each time the tab is opened.
  const back = useRef<HTMLButtonElement>(null);
  const before = afterOf(of.stored);
  useEffect(() => {
    if (!back.current || broughtIntoView.has(of)) return;
    broughtIntoView.add(of);
    back.current.scrollIntoView?.({ block: 'center' });
  }, [of]);
  return (
    <>
      <Band
        tone={of.notBack ? 'danger' : 'neutral'}
        size="table"
        error={error}
        actions={
          <>
            <Button ref={back} size="sm" isDisabled={isDisabled} onPress={() => setAsking(true)}>{t('acc.rep.back')}</Button>
            <Button size="sm" variant="ghost" isDisabled={isDisabled} onPress={onForget}>{t('acc.rep.works')}</Button>
          </>
        }
      >
        {of.notBack ? t('acc.rep.notBack') : t('acc.rep.kept')}
      </Band>
      <ConfirmDialog sign="shield" overlayId="computers-access-replace-back"
        isOpen={asking && !isDisabled}
        onOpenChange={(o) => !o && setAsking(false)}
        title={t('acc.rep.backTitle', { name })}
        // Never "as they were" of rules the API may refuse.
        body={t(before && mayRefuse(before, project) ? 'acc.rep.mayRefuse' : 'acc.rep.backBody')}
        consequences={changed ? [t('acc.rep.changed')] : undefined}
        confirmIcon="lock"
        confirmLabel={t('acc.rep.back')}
        onConfirm={() => { setAsking(false); onBack(); }}
      />
    </>
  );
}

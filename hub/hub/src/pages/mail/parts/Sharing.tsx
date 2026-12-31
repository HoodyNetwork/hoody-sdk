// A mailbox's sharing section. The owner shares the mailbox with one of their own projects, or stops sharing; everyone in
// that project then uses the mailbox at their project level. The project's people and their levels are the project's
// own: this section lists them read only and links to the Computers page's Projects view, where they are managed.
// Sharing is set on the base host only: a key limited to one realm sees why the section is off. Each write is proved
// by reading again, and a write whose outcome is unknown shows its band.
import { useCan, useCore } from '@core';
import { Beside, Button, ConfirmDialog, Facts, InlineActions, Notice, Row, Stack, StatusPill, SubSection, followPageLink, useGo, useDrawerParam, useWindow, usePageLink, useShellData, useStrings, type ActionSpec, type SectionActions, type SectionState } from '@kit';
import { ProjectChoice } from './Choose';
import { useState } from 'react';
import { links as computers, useNewProject } from '../../computers/links';
import { MEMBERS_MAX, source, useAllProjects, useWrite, type ShareVars } from '../data';
import { memberName, type Mailbox, type Members, type Project } from '../logic';
import strings from '../strings.en.json';
import { manageOff, sendOff } from './access.pure';
import { HeldWrites, ShowAllRealms, tell, useMailCtx } from './common';
import { UpgradeButton } from './upgrade';

type Read<D> = { data?: D | undefined; error: unknown; refetch: () => unknown };

type Level = Members['items'][number]['level'];

/** A person's project level: uniform dot + word style across all three levels, with what each level allows on hover. */
function LevelMark({ level }: { level: Level }) {
  const t = useStrings(strings);
  const label = t(`share.level.${level}`);
  return <StatusPill dot tone={level === 'delete' ? 'ok' : level === 'edit' ? 'info' : 'neutral'} tip={t('share.levelsHelp')}>{label}</StatusPill>;
}

function stateOf<D>(q: Read<D>, rows = 3): SectionState {
  if (q.data !== undefined) return { kind: 'ready' };
  if (q.error) return { kind: 'failed', error: q.error, onRetry: () => void q.refetch() };
  return { kind: 'loading', rows };
}

/** The sharing section's own state: what its body, bands and actions draw from. `onSaved`: the mailbox as a save left it
 *  (sharing moves its revision too). */
export function useSharing(m: Mailbox, onSaved: (m: Mailbox) => void) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const go = useGo();
  const computersLink = usePageLink('computers');
  const owner = m.role === 'owner';
  const allowed = ctx.usage?.items.get('sharing_allowed')?.allowed !== false;
  // Projects and their people live on the base host, which a key pinned to one realm never reaches.
  // A mailbox read without its project (an answer that leaves project_id out) cannot say whom it is shared with:
  // nothing is shown or changed until a read that carries it. The API sends the project to the owner only, so a
  // member's read without it is told the owner manages sharing, before any realm or read reason.
  const memberBlind = !owner && m.projectId === undefined;
  const off = !memberBlind && (ctx.realmLimited || m.projectId === undefined);
  const writeOff = !owner ? t('role.owner') : ctx.realmLimited ? t('tok.realm') : m.projectId === undefined ? t('share.unknown') : manageOff(t, ctx);
  // The projects list needs the account or projects.read; a project's people need the account or one of the
  // projects.members.* rights (the API takes any one of them for that read).
  const { account } = useCore();
  const can = { account: useCan('account'), read: useCan('projects.read'), invite: useCan('projects.members.invite'), roles: useCan('projects.members.change_roles'), remove: useCan('projects.members.remove') };
  const projectsRead = can.account || can.read;
  const membersRead = can.account || can.invite || can.roles || can.remove;
  // Setting a project hands the mailbox to its people, so the API asks for mail.send too (a paused account says so first).
  const sendWhy = sendOff(t, ctx);
  const pid = m.projectId ?? null;
  const [selection, setPicked] = useState<string | undefined>(undefined);
  const [shareId, openShare, closeShare] = useDrawerParam('share');
  const [stopping, setStopping] = useWindow(`mail-stop-sharing-${pid}`);
  // The people shown: those of the project the mailbox is shared with, or, before Share, those of the picked project.
  // The owner reads them to pick one; a member reads them to name the project the mailbox is shared with.
  const projects = source.useQuery<readonly Project[]>('projects', undefined, { enabled: (owner || pid !== null) && !off && projectsRead });
  // The later pages of the projects: to pick from, or when the project the mailbox is shared with is not in the first.
  const every = useAllProjects(projects.data, pid === null ? owner && allowed && !off && projectsRead : !projects.data?.some((p) => p.id === pid));
  // Only the account's own projects can take its mailbox (the list also holds projects others shared with it).
  const ownProjects = every.rows?.filter((p) => p.userId === account);
  // A mailbox being deleted takes no new project: Share says so, and an address that asks for it picks nothing.
  const deleting = m.state === 'deleting';
  const requested = pid === null && !deleting && owner && allowed && !off && projectsRead && shareId && ownProjects?.some((p) => p.id === shareId) ? shareId : undefined;
  const picked = requested ?? selection;
  const shown = pid ?? picked ?? null;
  const members = source.useQuery<Members, string>('members', shown ?? '', { enabled: shown !== null && !off && membersRead });
  // A project made here is picked; Share still asks before anybody gets the mailbox.
  const adding = useNewProject((made) => { setPicked(made); void projects.refetch(); }, owner && allowed && !off && projectsRead && writeOff === undefined && !deleting);
  // None of its own among those read so far says nothing about the rest.
  const noneYet = ownProjects?.length === 0 && every.more?.state === 'loading';
  const share = useWrite<ShareVars, Mailbox | null>('mailboxShare');

  const run = async (vars: ShareVars) => {
    const r = await share.run(vars);
    if (r.outcome === 'done' && r.data) onSaved(r.data);
    return tell(t, t('share.failed'), r, () => share.check());
  };
  const shareOff = writeOff ?? (deleting ? t('box.deleting') : undefined) ?? sendWhy ?? (!allowed ? t('ent.sharing_allowed.off') : !picked ? t('share.pickFirst') : undefined);
  const confirming = requested !== undefined && shareOff === undefined;
  const setConfirming = (open: boolean) => {
    if (!open) closeShare();
    else if (picked) openShare(picked);
  };
  // Stopping hands the mailbox back: in the section's menu, confirmed, like the other removals (never a button beside Manage).
  const stop = { id: 'share-stop', label: t('share.stop'), icon: 'x', tone: 'danger', opens: true, onAction: () => setStopping(true), isDisabled: writeOff !== undefined, disabledReason: writeOff } as const;
  // While the mailbox is being deleted the project's people can't use it, and a restore gives it back to them: Stop
  // sharing is offered in view then, not only in the menu (the API takes a change of the project alone meanwhile).
  const stopInView: ActionSpec = { id: 'share-stop-deleting', label: t('share.stop'), busy: share.running, onPress: () => setStopping(true), disabledReason: writeOff };
  const stopNow = async () => {
    if (!stopping || pid === null || writeOff !== undefined) return;
    setStopping(false);
    await run({ id: m.id, project: null });
  };
  // The way to where the project's people are managed: a quiet action for the owner (it leaves this page; the section's
  // one marked action is sharing itself). A member cannot manage them, so a member is not offered it.
  const people: ActionSpec | undefined = computersLink ? { id: 'share-people', label: t('share.people'), icon: 'chevron-right', onPress: () => (computersLink.kind === 'hub' ? go(computers.projects) : followPageLink(computersLink, go)) } : undefined;
  // Share answers the Project pick: it sits right under it (SharingBody), never at the top of the card above the realm
  // boxes, which save on their own and would scroll it away on a phone.
  const shareGo: ActionSpec = { id: 'share-go', label: t('share.go'), busy: share.running, onPress: () => setConfirming(true), disabledReason: shareOff };
  const actions: SectionActions | undefined = off || pid === null
    ? undefined
    : owner ? { ...(people ? { secondary: [people] as const } : {}), menu: [stop] } : undefined;
  // Shared: the section stands on its own (the project, the deleting note, Stop sharing) while the people load or fail to
  // load; their own part shows that.
  const state: SectionState | undefined = off
    ? undefined
    : pid !== null ? undefined : owner && allowed && projectsRead ? (noneYet ? { kind: 'loading', rows: 3 } : stateOf(projects)) : undefined;
  const confirm = async () => {
    if (!confirming) return;
    const p = requested;
    setConfirming(false);
    if (p && (await run({ id: m.id, project: p }))) setPicked(undefined);
  };
  // What sharing does is said where it is true and of use: shared, or free to share; never while the mailbox is being
  // deleted (nobody can use it then) or beside the words why it cannot be shared.
  const explained = !off && !deleting && (pid !== null || (owner && allowed && projectsRead));
  return {
    explained, owner, allowed, off, writeOff, pid, deleting, stopInView, picked, setPicked, confirming, setConfirming, confirm, stopping: stopping && pid !== null && writeOff === undefined, setStopping, stopNow, share, shareGo, state, actions,
    adding, projects: ownProjects, projectsMore: every.more, allProjects: every.rows, members, projectsRead, membersRead,
  };
}
type Sharing = ReturnType<typeof useSharing>;

/** The section's band for a write whose outcome is unknown. */
export function SharingHeld({ v }: { v: Sharing }) {
  const t = useStrings(strings);
  return <HeldWrites write={v.share} text={t('held.share')} />;
}

/** The project's people and their project levels, read only, with what each level may do. Their loading and failed
 *  states are those of the SubSection around them, so the Share confirm never shows nobody. */
function People({ v }: { v: Sharing }) {
  const t = useStrings(strings);
  if (!v.membersRead) return <Notice level="calm">{t('tok.projects')}</Notice>;
  const data = v.members.data;
  if (data === undefined) return null;
  const rows = data.items;
  return (
    <>
      {rows.length === 0
        ? <Notice level="calm">{t('share.noMembers')}</Notice>
        // One row a person, on the edges of the "Shared with" row above: the name at the row's start, in full ink (it is
        // who the row is about), the level at its end.
        : <Facts label={t('share.members')} layout="spec" columns={1} items={rows.map((x) => ({ label: memberName(x) || t('share.someone'), name: true, value: <LevelMark level={x.level} /> }))} />}
      {data.total > rows.length ? <Notice level="calm">{t('share.capped', { count: Math.min(rows.length, MEMBERS_MAX) })}</Notice> : null}
    </>
  );
}

export function SharingBody({ v }: { v: Sharing }) {
  const t = useStrings(strings);
  const { realmLimited } = useMailCtx();
  const { realmId } = useShellData();
  const { owner, pid } = v;
  if (v.off) {
    if (realmLimited) return <Notice level="calm">{t('tok.realm')}</Notice>;
    // "Open it from All realms": the way there, one press away (in All realms already, the words alone).
    return realmId === 'all' ? <Notice level="calm">{t('share.unknown')}</Notice> : <Stack gap={1}><Notice level="calm">{t('share.unknown')}</Notice><Row><ShowAllRealms /></Row></Stack>;
  }
  if (pid === null) {
    if (!owner) return <Notice level="calm">{t('role.owner')}</Notice>;
    if (!v.projectsRead) return <Notice level="calm">{t('tok.projects')}</Notice>;
    if (!v.allowed) return <Stack gap={1}><Notice level="calm">{t('ent.sharing_allowed.off')}</Notice><Row><UpgradeButton /></Row></Stack>;
    if (v.projects?.length === 0 && !v.projectsMore) {
      const { add } = v.adding;
      return (
        <Stack gap={1}>
          <Notice level="calm">{t('share.noProjects')}</Notice>
          {add ? <Row><Button literal size="sm" icon="plus" onPress={add.onPress}>{add.label}</Button></Row> : null}
          <Beside panel={v.adding.panel} />
        </Stack>
      );
    }
    const name = v.projects?.find((p) => p.id === v.picked)?.name ?? '';
    return (
      <>
        <ProjectChoice label={t('share.pick')} placeholder={t('share.pickFirst')} projects={v.projects} more={v.projectsMore} value={v.picked} onChange={v.setPicked} isDisabled={v.writeOff !== undefined || v.deleting} add={v.adding.add} />
        <Beside panel={v.adding.panel} />
        <InlineActions actions={[]} primary={v.shareGo} />
        <Notice level="calm">{t('share.otp')}</Notice>
        <ConfirmDialog sign="mail" overlayId="mail-share-confirm" confirmIcon="realm"
          isOpen={v.confirming && v.picked !== undefined}
          onOpenChange={(o) => (o ? undefined : v.setConfirming(false))}
          title={t('share.confirmTitle', { project: name })}
          body={t('share.confirmBody', { project: name })}
          confirmLabel={t('share.go')}
          busy={v.share.running}
          onConfirm={() => void v.confirm()}
        >
          {/* The people who get the mailbox, read before Share is pressed: a skeleton while they load, and a failed
              read says so with Try again. */}
          <SubSection title={t('share.members')} state={v.membersRead ? stateOf(v.members, 2) : undefined}>
            <People v={v} />
          </SubSection>
        </ConfirmDialog>
      </>
    );
  }
  const project = v.allProjects?.find((p) => p.id === pid)?.name;
  return (
    <Stack gap={3}>
      {project !== undefined ? <Facts items={[{ label: t('share.project'), value: project }]} layout="spec" columns={1} /> : null}
      {owner && v.deleting ? (
        <Stack gap={1}>
          <Notice level="calm">{t('share.deletingNote')}</Notice>
          <InlineActions actions={[v.stopInView]} />
        </Stack>
      ) : null}
      {/* The people are a part of their own, under their own heading: never one run with the project's row. */}
      {/* While the people are read their part waits off screen (the project, the note and Stop sharing stand above);
          a failed read shows the part with its Try again. */}
      {v.membersRead && v.members.data === undefined && !v.members.error ? null : (
        <SubSection title={t('share.members')} state={v.membersRead && v.members.data === undefined ? stateOf(v.members) : undefined}>
          <People v={v} />
        </SubSection>
      )}
      <ConfirmDialog sign="mail" overlayId="mail-share-stop" confirmIcon="x" tone="danger" isOpen={v.stopping} onOpenChange={(o) => (o ? undefined : v.setStopping(false))}
        title={project !== undefined ? t('share.stopTitle', { project }) : t('share.stopTitleUnnamed')} body={t('share.stopBody')} confirmLabel={t('share.stop')} busy={v.share.running} onConfirm={() => void v.stopNow()} />
    </Stack>
  );
}

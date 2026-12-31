// A folder's page, /ai/f/<key>?computer=<handle>&realm=<global|id>. Everything it shows is
// the link's folder on the link's computer in the link's realm, never the top bar's. Title = the folder's
// name, with its path and computer under it. Tabs: Chats (home/Chats.tsx: a message box, this folder's chats, and beside
// them the repository with Sync and what runs), Repository, Memory, Automations. One head for all of them, and under it
// the band of the folder's last write. A link that is not complete (key.ts, folder.ts) reads nothing and says so.
// The route is mounted by the /ai routes.
import { artFolder, Drawing, EmptyState, ErrorState, LinkButton, Row, Skeleton, Tabs, usePathname, useSearchParam, useStrings } from '@kit';
import { LookPage, PageLead } from '@kit/look';
import { useMemo } from 'react';
import { useCurrentComputer } from '@core';
import { useRealmName } from '../parts/Pane';
import paneStrings from '../parts/Pane.strings.en.json';
import { links } from '../links';
import { folderAtOf, folderLinkOf, keyOfPath, useFolderComputer, type AccountComputer, type FolderLink } from './folder';
import { folderName } from './key';
import { useFolderWrites, WriteBand } from './Commit';
import { Chats } from './home/Chats';
import { Automated } from './home/Automated';
import { Remembered } from './home/Remembered';
import { useNewChatIn } from './home/start';
import { WhileOff } from './home/WhileOff';
import home from './home/home.strings.en.json';
import Repository from './Repository';
import type { FolderAt } from './data';
import k from '../crew/crew.module.css';
import s from './FolderPage.module.css';
import strings from './strings.en.json';

type TabId = 'chats' | 'repository' | 'memory' | 'automations';
const TABS: readonly TabId[] = ['chats', 'repository', 'memory', 'automations'];
/** The AI tab: where an incomplete link sends the person. */
export const AI_HREF = '/ai';

export default function FolderPage() {
  const pathname = usePathname();
  const [computer] = useSearchParam('computer');
  const [realm] = useSearchParam('realm');
  const link = useMemo(() => folderLinkOf(keyOfPath(pathname), computer, realm), [pathname, computer, realm]);
  return link ? <Found link={link} /> : <Incomplete />;
}

function Incomplete() {
  const t = useStrings(strings);
  return (
    <section className={s.page} aria-label={t('folder.region')}>
      <EmptyState
        icon="files"
        picture={<Drawing art={artFolder} />}
        title={t('folder.incomplete.title')}
        body={t('folder.incomplete.body')}
        action={<LinkButton size="sm" variant="primary" href={AI_HREF}>{t('folder.openAi')}</LinkButton>}
      />
    </section>
  );
}

function Found({ link }: { link: FolderLink }) {
  const t = useStrings(strings);
  const { state, retry, retrying } = useFolderComputer(link);
  const name = folderName(link.path);
  // One folder per mount: a link to another folder (computer, realm, path) starts afresh, its writes and confirms included.
  if (state.kind === 'found') return <Folder key={`${state.computer.id}\u0000${link.realm}\u0000${link.path}`} link={link} computer={state.computer} />;
  let body;
  if (state.kind === 'pending') body = <Skeleton variant="table" rows={3} columns={2} />;
  else if (state.kind === 'error') body = <ErrorState title={t('folder.computers.failed')} error={state.error} onRetry={retry} retrying={retrying} />;
  else {
    body = (
      <EmptyState
        icon="files"
        title={t(state.kind === 'unchecked' ? 'folder.unchecked.title' : state.kind === 'twin' ? 'folder.twin.title' : 'folder.missing.title')}
        body={t(state.kind === 'unchecked' ? 'folder.unchecked.body' : state.kind === 'twin' ? 'folder.twin.body' : 'folder.missing.body', { handle: link.handle })}
        action={<LinkButton size="sm" variant="secondary" href={AI_HREF}>{t('folder.openAi')}</LinkButton>}
      />
    );
  }
  return (
    <section className={k.inner} data-ai-place="folder" aria-label={t('folder.label', { name })}>
      <LookPage>
        <PageLead title={name} sign="folder" why={link.path} />
        {body}
      </LookPage>
    </section>
  );
}

function Folder({ link, computer }: { link: FolderLink; computer: AccountComputer }) {
  const t = useStrings(strings);
  const at = useMemo<FolderAt>(() => folderAtOf(link, computer), [link, computer]);
  const [tab, setTab] = useSearchParam('tab');
  const open: TabId = TABS.includes(tab as TabId) ? (tab as TabId) : 'chats';
  const realmName = useRealmName();
  const name = folderName(link.path);
  const flow = useFolderWrites(at);
  const th = useStrings(home);
  const fresh = useNewChatIn(at);
  // Memory and Automations read the top bar's computer. A folder link can point to another one.
  const current = useCurrentComputer();
  const same = current?.project.id === at.target.project.id && current.container.id === at.target.container.id;
  const show = (id: TabId) => setTab(id === 'chats' ? undefined : id, { replace: true });
  return (
    <section className={k.inner} data-ai-place="folder" aria-label={t('folder.label', { name })}>
      <LookPage>
        <PageLead
          title={name}
          sign="folder"
          why={th('head.why', { path: link.path, computer: computer.name })}
          // Chats has the message box in its place; the repository's own yellow button is Commit.
          {...(open === 'chats' ? {} : {
            action: <LinkButton variant={open === 'repository' ? 'secondary' : 'primary'} icon="plus" href={fresh.href} onPress={fresh.before}>{th('head.new')}</LinkButton>,
            short: th('head.newShort'),
          })}
          tabs={<Tabs<TabId> label={t('folder.tabs')} value={open} onChange={show} items={TABS.map((id) => ({ id, label: t(`folder.tab.${id}` as const) }))} shown={4} />}
        />
        <WriteBand flow={flow} at={at} />
        {open === 'chats' ? <Chats at={at} computer={computer} flow={flow} onRepository={() => show('repository')} />
          : (
            <WhileOff at={at} computer={computer}>
              {open === 'repository' ? <Repository at={at} names={{ computer: computer.name, realm: realmName(at.realm) }} writes={flow} />
                : !same ? <Pointer same={false} kind={open} />
                : open === 'memory' ? <Remembered at={at} pointer={<Pointer same kind="memory" />} />
                : <Automated at={at} computer={computer} pointer={<Pointer same kind="automations" />} />}
            </WhileOff>
          )}
      </LookPage>
    </section>
  );
}

/** `same`: the top bar shows the folder's own place, so the page it names is about this folder's computer and realm. */
function Pointer({ kind, same }: { kind: 'memory' | 'automations'; same: boolean }) {
  const t = useStrings(strings);
  const tp = useStrings(paneStrings);
  return (
    <EmptyState
      size="sm"
      icon={kind === 'memory' ? 'database' : 'workflow'}
      title={t(`folder.${kind}.title`)}
      body={t(`folder.${kind}.body`)}
      action={same && (kind === 'memory' ? (
        <LinkButton size="sm" variant="primary" href={links.memory}>{tp('knowledge.memory')}</LinkButton>
      ) : (
        <Row wrap>
          <LinkButton size="sm" variant="primary" href={links.workflows}>{tp('auto.workflows')}</LinkButton>
          <LinkButton size="sm" variant="secondary" href={links.loops}>{tp('auto.loops')}</LinkButton>
        </Row>
      ))}
    />
  );
}

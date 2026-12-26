import type { useStrings } from '@kit';
import type { PaidWait } from '../../logic';
import type strings from '../../strings.en.json';
import type { ProjectState } from '../ProjectPick';
import { jumpReason } from './Jump';
import { paidReason } from './Paid';
import type { ServerIssue } from './Where';

type Translate = ReturnType<typeof useStrings<typeof strings>>;

function serverReason(t: Translate, issue: ServerIssue) {
  if (issue === 'loading') return t('create.waitServers');
  const words = issue === 'unread' ? t('create.sum.serversUnread')
    : issue === 'empty' ? t('create.needServer')
    : issue === 'full' ? t('create.needRoom')
    : issue === 'pick' ? t('create.chooseServer')
    : paidReason(t, issue);
  return jumpReason(words, 'server');
}

function projectReason(t: Translate, issue: ProjectState | 'gone', held?: boolean) {
  if (issue === 'ok') return undefined;
  if (issue === 'loading') return t('create.waitProjects');
  const words = issue === 'unread' ? t('create.sum.projectsUnread')
    : held ? t('create.checkProject')
    : issue === 'none' ? t('create.needProject') : t('create.chooseProject');
  return jumpReason(words, 'project');
}

// One reason, in decision order. The inline project editor owns the footer until it finishes.
export function createReason(t: Translate, o: {
  serverIssue: ServerIssue | null;
  /** The default that moved to another one a moment ago. */
  moved: 'server' | 'project' | undefined;
  projectState: ProjectState | 'gone';
  projBusy: boolean;
  newDraft: boolean;
  projHeld: boolean;
  awaiting: boolean;
  errors: Record<string, string>;
  expand: () => void;
}) {
  if (o.projBusy) return t('create.makingProject');
  if (o.newDraft) return jumpReason(t('create.newProjectOpen'), 'project');
  if (o.awaiting && o.projectState !== 'unread') return t('create.waitProjects');
  if (o.errors.name) return jumpReason(t('create.checkName'), 'name');
  if (o.errors.color) return jumpReason(t('create.checkColour'), 'color');
  if (o.serverIssue) return serverReason(t, o.serverIssue);
  if (o.moved) return jumpReason(t(o.moved === 'server' ? 'create.checkServer' : 'create.checkProject'), o.moved);
  if (o.projectState !== 'ok') return projectReason(t, o.projectState, o.projHeld);
  if (o.errors.kvm) return jumpReason(t('create.checkKvm'), 'kvm', o.expand);
  if (o.errors.ssh) return jumpReason(t('create.checkSsh'), 'ssh', o.expand);
  if (o.errors.comment) return jumpReason(t('create.checkComment'), 'comment', o.expand);
  if (o.errors.env) return jumpReason(t('create.checkEnv'), 'env', o.expand);
  return undefined;
}

export function copyReason(t: Translate, o: {
  source: boolean;
  named: boolean;
  loading: boolean;
  unread: boolean;
  wait: PaidWait | null;
  hasServer: boolean;
  projectState: ProjectState;
}) {
  if (!o.source) return jumpReason(t('create.sum.copyPick'), 'source');
  if (!o.named) return jumpReason(t('create.checkName'), 'name');
  if (o.unread) return serverReason(t, 'unread');
  if (o.loading) return t('create.waitServers');
  if (o.wait) return serverReason(t, o.wait);
  if (!o.hasServer) return jumpReason(t('create.copyRoom'), 'source');
  return projectReason(t, o.projectState);
}

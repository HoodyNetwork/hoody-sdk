import type { useStrings } from '@kit';
import type { PaidWait } from '../../logic';
import type strings from '../../strings.en.json';
import type { ProjectState } from '../ProjectPick';
import { jumpReason } from './Jump';
import { paidReason } from './Paid';
import type { ServerIssue } from './Where';

type Translate = ReturnType<typeof useStrings<typeof strings>>;

function serverReason(t: Translate, issue: ServerIssue, show?: () => void) {
  if (issue === 'loading') return t('create.waitServers');
  const words = issue === 'unread' ? t('create.sum.serversUnread')
    : issue === 'empty' ? t('create.needServer')
    : issue === 'full' ? t('create.needRoom')
    : issue === 'pick' ? t('create.chooseServer')
    : paidReason(t, issue);
  return jumpReason(words, 'server', show);
}

function projectReason(t: Translate, issue: ProjectState | 'gone', held?: boolean, show?: () => void) {
  if (issue === 'ok') return undefined;
  if (issue === 'loading') return t('create.waitProjects');
  const words = issue === 'unread' ? t('create.sum.projectsUnread')
    : held ? t('create.checkProject')
    : issue === 'none' ? t('create.needProject') : t('create.chooseProject');
  return jumpReason(words, 'project', show);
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
  /** Brings the field's place in the second step, or in the terminal's fold, into view. */
  expand: (field: 'kvm' | 'ssh' | 'comment' | 'env') => void;
  /** Brings the first step back while the second one stands in its place. */
  first: (() => void) | undefined;
}) {
  if (o.projBusy) return t('create.makingProject');
  if (o.newDraft) return jumpReason(t('create.newProjectOpen'), 'project', o.first);
  if (o.awaiting && o.projectState !== 'unread') return t('create.waitProjects');
  if (o.errors.name) return jumpReason(t('create.checkName'), 'name', o.first);
  if (o.errors.color) return jumpReason(t('create.checkColour'), 'color', o.first);
  if (o.serverIssue) return serverReason(t, o.serverIssue, o.first);
  if (o.moved) return jumpReason(t(o.moved === 'server' ? 'create.checkServer' : 'create.checkProject'), o.moved, o.first);
  if (o.projectState !== 'ok') return projectReason(t, o.projectState, o.projHeld, o.first);
  if (o.errors.kvm) return jumpReason(t('create.checkKvm'), 'kvm', () => o.expand('kvm'));
  if (o.errors.ssh) return jumpReason(t('create.checkSsh'), 'ssh', () => o.expand('ssh'));
  if (o.errors.comment) return jumpReason(t('create.checkComment'), 'comment', () => o.expand('comment'));
  if (o.errors.env) return jumpReason(t('create.checkEnv'), 'env', () => o.expand('env'));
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

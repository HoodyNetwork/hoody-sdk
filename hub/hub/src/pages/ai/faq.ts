// The AI tab's questions: one list for the whole tab, each question on the screen it is about (`on`). A screen shows its own
// as its "Questions" section (faq={{ items, on: '<screen>' }}); 'link' stands on none, since it is about something that just
// happened (in a chat, or to a loop or TODO): the FaqLink there shows it. Any screen may also link to a question (FaqLink), which goes to it where
// it stands on the page and else shows the answer as a peek. Each screen builds the list from the tab's own strings
// (pageFaq(useStrings(strings))).
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;
type Id = 'defaultModel' | 'claudeCode' | 'agents' | 'skillTrust' | 'instructionsMemory' | 'autoKinds' | 'workflowRuns' | 'rulesHooks' | 'connections' | 'settle'
  | 'autoRun' | 'autoCancel' | 'autoUnsure' | 'autoNotSent' | 'loopChange' | 'forkUnconfirmed' | 'strictApprovals' | 'workflowUnknown';

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<Id, FaqItem> } {
  const items = [
    { id: 'defaultModel', q: t('faq.defaultModel.q'), a: t('faq.defaultModel.a'), on: 'models' },
    { id: 'claudeCode', q: t('faq.claudeCode.q'), a: t('faq.claudeCode.a'), on: 'models' },
    { id: 'agents', q: t('faq.agents.q'), a: t('faq.agents.a'), on: 'agents' },
    { id: 'skillTrust', q: t('faq.skillTrust.q'), a: t('faq.skillTrust.a'), on: 'skills' },
    { id: 'instructionsMemory', q: t('faq.instructionsMemory.q'), a: t('faq.instructionsMemory.a'), on: 'instructions' },
    { id: 'autoKinds', q: t('faq.autoKinds.q'), a: t('faq.autoKinds.a'), on: 'loops' },
    { id: 'workflowRuns', q: t('faq.workflowRuns.q'), a: t('faq.workflowRuns.a'), on: 'workflows' },
    { id: 'rulesHooks', q: t('faq.rulesHooks.q'), a: t('faq.rulesHooks.a'), on: 'rules' },
    { id: 'connections', q: t('faq.connections.q'), a: t('faq.connections.a'), on: 'connections' },
    { id: 'settle', q: t('faq.settle.q'), a: t('faq.settle.a'), on: 'link' },
    { id: 'autoRun', q: t('faq.autoRun.q'), a: t('faq.autoRun.a'), on: 'todos' },
    { id: 'autoCancel', q: t('faq.autoCancel.q'), a: t('faq.autoCancel.a'), on: 'todos' },
    { id: 'autoUnsure', q: t('faq.autoUnsure.q'), a: t('faq.autoUnsure.a'), on: 'link' },
    { id: 'autoNotSent', q: t('faq.autoNotSent.q'), a: t('faq.autoNotSent.a'), on: 'link' },
    { id: 'loopChange', q: t('faq.loopChange.q'), a: t('faq.loopChange.a'), on: 'loops' },
    { id: 'forkUnconfirmed', q: t('faq.forkUnconfirmed.q'), a: t('faq.forkUnconfirmed.a'), on: 'link' },
    { id: 'strictApprovals', q: t('faq.strictApprovals.q'), a: t('faq.strictApprovals.a'), on: 'rules' },
    { id: 'workflowUnknown', q: t('faq.workflowUnknown.q'), a: t('faq.workflowUnknown.a'), on: 'workflows' },
  ];
  return {
    items,
    byId: { defaultModel: items[0]!, claudeCode: items[1]!, agents: items[2]!, skillTrust: items[3]!, instructionsMemory: items[4]!, autoKinds: items[5]!, workflowRuns: items[6]!, rulesHooks: items[7]!, connections: items[8]!, settle: items[9]!,
      autoRun: items[10]!, autoCancel: items[11]!, autoUnsure: items[12]!, autoNotSent: items[13]!, loopChange: items[14]!, forkUnconfirmed: items[15]!, strictApprovals: items[16]!, workflowUnknown: items[17]!,
    },
  };
}

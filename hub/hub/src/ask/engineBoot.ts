// engineBoot.ts: Ask's engines and the providers pages reach them through, as one chunk. ask/index.ts starts loading it
// as the boot chunk runs, and the web Hub waits for it beside @core's boot before its first render (app/main.tsx), so a
// page never draws before the providers are in, as when they were part of the boot chunk. Loading registry.ts binds the
// shell's reads (dockState.ts).
import { provideConversations } from '@kit/agent/conversations';
import { provideActiveConversations } from '@kit/agent/conversationsActive';
import { provideForkList } from '@kit/agent/forkList';
import { askActiveConversations } from './active';
import { askForkList } from './forkList';
import { provideExportFailure } from '@kit/agent/exportMessages';
import { failureKey } from './logic';
import { refusalWords } from './refusal';
import words from './strings.en.json';
import { askConversations } from './source';
// Pages reach a conversation's (read-only) source through kit/agent/conversations, never ask/.
provideConversations(askConversations);
// The active twin: a source that can send, only through the activateSource door (ask/active.ts).
provideActiveConversations(askActiveConversations);
// The unconfirmed forks of a computer and realm, with no chat's engine.
provideForkList(askForkList);

provideExportFailure(code => {
  const key = failureKey(code);
  return refusalWords(code) ?? words[(key === 'ask.failed' ? 'ask.o.failed' : key) as keyof typeof words];
});

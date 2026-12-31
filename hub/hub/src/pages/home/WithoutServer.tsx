// AI & Bots for an account with no server, on a web page: the page New shows it too (what a Bot and an agent do, the plans, where the
// free server stands). The claim, an invite code and the check are on Plans, and its button leads there. A terminal keeps the setup,
// and so does an account whose server ended (view.tsx).
import { ComputerRequired, useStrings } from '@kit';
import { BotPitch } from '../bots/links';
import strings from './strings.en.json';

/** `claimable`: the free server can be claimed at once (ServerPitch). */
export default function WithoutServer({ claimable }: { claimable: boolean }) {
  const t = useStrings(strings);
  return <BotPitch chat claimable={claimable} before={<ComputerRequired inline state="none" title={t('empty.titleAll')} body={t('empty.bodyAll')} />} />;
}

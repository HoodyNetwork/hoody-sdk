// The keys page: three tabs (API keys, SSH key, Shared access) behind one route. A shared-access (token)
// session never gets here in the shell; the limited state covers the page being opened anyway.
import { EmptyState, LinkedComputerPage, matchScreen, useLinkedComputer, useStrings, useSubPath } from "@kit";
import { useState, type ComponentProps } from "react";
import { useIsAccount } from "./data";
import { KeysTab } from "./parts/KeysTab";
import { SharedTab } from "./parts/SharedTab";
import { SshTab } from "./parts/SshTab";
import { useTabCounts } from "./parts/tabCounts";
import { SCREENS, type TabId } from "./screens";
import strings from "./strings.en.json";

export default function KeysPage() {
  const t = useStrings(strings);
  // The tab is the first segment under /keys (anything after it is ignored); one no screen names shows API keys.
  const [first] = useSubPath("/keys");
  const tab = (matchScreen(first ? [first] : [], SCREENS)?.id ?? "keys") as TabId;
  const account = useIsAccount();
  if (!account)
    return (
      <EmptyState
        icon="key"
        title={t("st.limited.title")}
        body={t("st.limited.body")}
      />
    );
  return <AccountTabs tab={tab} />;
}

/** The SSH key tab sets the key of the computer shown, so a link that names its computer (`?computer=`) shows that one first. */
function SshOfLink(p: ComponentProps<typeof SshTab>) {
  const t = useStrings(strings);
  const link = useLinkedComputer();
  const [linked, setLinked] = useState(false);
  if (link && !linked) setLinked(true);
  return link ? <LinkedComputerPage link={link} header={{ title: t("title"), subtitle: t("ssh.what") }} /> : <SshTab {...p} fromLink={linked} />;
}

/** Account sessions only: the counts read the key list, which a token session never asks for. Every tab shows both
 *  count badges, not only its own. */
function AccountTabs({ tab }: { tab: TabId }) {
  const counts = useTabCounts();
  if (tab === "ssh") return <SshOfLink keysCount={counts.keys} sharedCount={counts.shared} />;
  if (tab === "shared") return <SharedTab keysCount={counts.keys} />;
  return <KeysTab sharedCount={counts.shared} />;
}

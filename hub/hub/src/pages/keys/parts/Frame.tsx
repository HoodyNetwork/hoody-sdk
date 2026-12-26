// The page's chrome for the kit layouts every tab is drawn with (ListDetailPage for API keys, DetailPage for SSH key and
// Shared access): the header (title, lede, the agent hint, the tab's primary action), the three tabs as the layout's view
// switch and the page-level notices (held key changes no row can show, then the tab's own notice: KeysBanner). Each tab
// passes the page's questions itself (faq={{ items }}: the search index reads them where they are drawn).
// The tabs are routes: a switch goes to the tab's address (a history entry), so Back walks between them and each is a
// deep link.
import {
  AgentHint,
  useGo,
  useStrings,
  type PageHeaderProps,
  type PageViews,
  type PrimaryAction,
} from "@kit";
import { useAgentScopeFacts } from "@core";
import { useMemo, type ReactNode } from "react";
import { useKeyList, useUnshownHolds } from "../data";
import type { TabId } from "../screens";
import { UnshownHolds } from "./UnshownHolds";
import strings from "../strings.en.json";

export type { TabId } from "../screens";

const HREF: Record<TabId, string> = {
  keys: "/keys",
  ssh: "/keys/ssh",
  shared: "/keys/shared",
};

export interface ChromeProps {
  tab: TabId;
  /** The primary action of the current tab: last in the header, the floating button on phone width. */
  primary?: PrimaryAction;
  /** One accent per screen: an open detail's own primary (or an empty list's own) is the accent, so the tab's turns
   * secondary and does not float. */
  primaryQuiet?: boolean;
  counts?: Partial<Record<TabId, number | undefined>>;
}

export interface Held {
  holds: ReturnType<typeof useUnshownHolds>["holds"];
  check: () => void;
  dismiss: ReturnType<typeof useUnshownHolds>["dismiss"];
}

/** Whether the page's banner has anything to show: held changes no row can show, or the tab's own notice. */
export const hasBanner = (held: Held, notice?: ReactNode): boolean => held.holds.length > 0 || !!notice;

/** The page-level notices, in the layout's banner: held key changes no row can show (on every tab), then the tab's
 *  own notice. */
export function KeysBanner({ held, notice }: { held: Held; notice?: ReactNode }) {
  return (
    <>
      {held.holds.length > 0 && <UnshownHolds holds={held.holds} onCheck={held.check} onDismiss={held.dismiss} />}
      {notice}
    </>
  );
}

export interface Chrome {
  /** No context line and no page menu: the same header fits ListDetailPage and DetailPage. */
  header: Omit<PageHeaderProps, "context" | "menu">;
  views: PageViews<TabId>;
  /** The page-level notices for the layout's `banner` (KeysBanner): held key changes no row can show. */
  held: Held;
}

export function useKeysChrome({ tab, primary, primaryQuiet = false, counts }: ChromeProps): Chrome {
  const t = useStrings(strings);
  const go = useGo();
  const agentFacts = useAgentScopeFacts(null);
  // Held key changes no row can show: on every tab, above the tab's own notice.
  const list = useKeyList();
  const unshown = useUnshownHolds(list.data?.rows);
  const held: Held = { holds: unshown.holds, check: () => void list.refetch(), dismiss: unshown.dismiss };
  const header: Chrome["header"] = {
    title: t("title"),
    subtitle: t("subtitle"),
    // Straight in the header's own actions, as on every page: the header lines its words up with the title on a phone.
    actions: <AgentHint page="keys" facts={agentFacts} />,
    primary,
    primaryQuiet,
    primaryAsFab: !primaryQuiet,
  };
  const keysCount = counts?.keys;
  const sharedCount = counts?.shared;
  const views = useMemo<PageViews<TabId>>(
    () => ({
      label: t("tabs.label"),
      // A count badge says what it counts ("3 keys", "1 share"), and those words join the tab's name. The SSH tab
      // never has a count.
      items: [
        { id: "keys", label: t("tab.keys"), badge: keysCount, badgeUnit: (n: number) => t("tab.keysUnit", { count: n }) },
        { id: "ssh", label: t("tab.ssh") },
        { id: "shared", label: t("tab.shared"), badge: sharedCount, badgeUnit: (n: number) => t("tab.sharedUnit", { count: n }) },
      ],
      value: tab,
      onChange: (id: TabId) => {
        if (id !== tab) go(HREF[id]);
      },
    }),
    [t, tab, go, keysCount, sharedCount],
  );
  return { header, views, held };
}

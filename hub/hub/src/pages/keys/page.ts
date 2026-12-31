// Manifest of the keys page (PageManifest, src/kit/page.ts). A security-sensitive page.
import { definePage } from "@kit";
import { SCREENS } from "./screens";
import strings from "./strings.en.json";

export default definePage({
  id: "keys",
  path: "/keys",
  title: "title",
  description:
    "API keys, the SSH key of a computer and shared access, for people and agents that act for you.",
  nav: { group: "main", order: 100, icon: "hoody-private-key", label: "nav" },
  layout: 'list-detail',
  screens: SCREENS,
  // SSH key and Shared access are one-object pages (the computer's key; the realm's shares) on the same header and tabs.
  subLayouts: { ssh: 'detail', shared: 'detail' },
  load: () => import("./view"),
  status: 'ready',
  sensitive: true,
  strings,
  commands: [
    { id: "open", label: "cmd.open", keywords: ["api keys", "tokens"] },
    // Opens the New key form, not just the list.
    { id: "new", label: "cmd.new", to: "/keys?new=1", icon: "plus", keywords: ["new", "token"] },
    // Each opens its tab (they opened API keys). The tab names are search words too: the kit view switch the tabs now
    // are is not in the search index (a request), so Jump to finds "SSH keys" and "Shared access" here.
    { id: "ssh", label: "cmd.ssh", to: "/keys/ssh", keywords: ["ssh keys", "authorized keys"] },
    { id: "share", label: "cmd.share", to: "/keys/shared", keywords: ["shared access", "shares"] },
  ],
});

// Public hrefs of the keys page: the only file other pages may import from this folder.
export const links = {
  list: "/keys",
  ssh: "/keys/ssh",
  /** The SSH key of one computer (core computerSel): the tab shows that computer first, whatever the top bar shows. */
  sshOf: (sel: string) => `/keys/ssh?computer=${encodeURIComponent(sel)}`,
  shared: "/keys/shared",
  item: (handle: string) => `/keys?sel=${encodeURIComponent(handle)}`,
  /** The list searched for a key's name (a notice names a token by its name only): the person picks the key there. */
  find: (name: string) => `/keys?q=${encodeURIComponent(name)}`,
  /** Open the New key form once (Home's first steps). */
  create: "/keys?new=1",
  /** The same form with a set of rights already ticked, for a page that shows how to call it from one's own program. The set
   *  is one of the fixed ones this page knows (logic.ts KEY_SETS), never a list; the person can change every tick. */
  createFor: (set: "mail-read" | "mail-send") => `/keys?new=1&for=${set}`,
  /** Open "Share a realm" once (the shell's realm menu); `realm` is preselected when the account lists it. It rides
   *  the shell's realm-link key (shell/realmParam.tsx OPEN_REALM, pinned equal there): the shell switches to it
   *  first. */
  shareRealm: (realm?: string) => (realm ? `/keys/shared?share=1&open_realm=${encodeURIComponent(realm)}` : "/keys/shared?share=1"),
} as const;

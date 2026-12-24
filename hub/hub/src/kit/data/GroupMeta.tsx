// A fact about a computer in its own group, with nothing to do about it ("It has more than the list shows."): one quiet
// line with no frame. DataTable.module.css draws it (`.groupNote > [data-group-meta]`); the terminal, GroupMeta.term.tsx.

/** One quiet line of group metadata (GroupNotes: a note with no tone, icon, action or computer name). */
export function GroupMeta({ text }: { text: string }) {
  return <span data-group-meta="">{text}</span>;
}

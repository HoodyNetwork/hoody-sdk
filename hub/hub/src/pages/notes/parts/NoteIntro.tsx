// What a note can hold and do: one heading and four things, each read off the Notes program (hoody-notes editor/commands: page-embed,
// embed, table, kanban, drawing; the document, edits and comments requests; typing-seen-live; export as Markdown or HTML).
//   over All notes   small, and hidden for good by its x (kept in this browser); then the "?" of the page still says it (faq.ts)
//   without a note   larger, under New note
import { CanDo, useStoredPaneFlag, useStrings } from '@kit';
import strings from '../strings.en.json';

export function NoteIntro({ large = false }: { large?: boolean }) {
  const t = useStrings(strings);
  const [hidden, setHidden] = useStoredPaneFlag('notes.intro', 'fold');
  if (hidden && !large) return null;
  return (
    <CanDo
      title={t('intro.title')}
      items={[
        { id: 'pages', icon: 'notes', name: t('intro.pages'), line: t('intro.pages.line') },
        { id: 'agents', icon: 'bot', name: t('intro.agents'), line: t('intro.agents.line') },
        { id: 'together', icon: 'account', name: t('intro.together'), line: t('intro.together.line') },
        { id: 'export', icon: 'download', name: t('intro.export'), line: t('intro.export.line') },
      ]}
      large={large}
      {...(large ? {} : { hideLabel: t('intro.hide'), onHide: () => setHidden(true) })}
    />
  );
}

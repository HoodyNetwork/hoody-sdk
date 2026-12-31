// Details of a ready-made Bot: everything it is made with, each part folded. The texts are big, so they load when the
// first fold opens; every fold then has them.
import { AnatomySection, CodeBlock, Disclosure, Drawer, Facts, ItemList, MarkdownViewer, Spinner, Stack, useDrawerParam, useSearchParam, useStrings } from '@kit';
import { useEffect, useState, type ReactNode } from 'react';
import { inTheirLanguage } from './add.logic';
import type { ReadyBot } from './catalogue';
import ownStrings from './Pages.strings.en.json';
import strings from './Ready.strings.en.json';
import { roleOf } from './said';
import { filled, loadTexts, type BotTexts } from './texts';

const PLAYBOOK = 'PLAYBOOK.md';
/** Each text goes by its file's name, the one a download gets: the fold's own title stands right above it. */
const fileOf = (bot: ReadyBot, text: 'instructions' | 'limits' | 'first-message'): string => `${bot.slug}-${text}.md`;
type Loaded = { state: 'waiting' } | { state: 'ok'; texts: BotTexts } | { state: 'failed'; error: unknown };

/** The texts of one Bot, asked for once `wanted`. */
function useTexts({ id, slug }: ReadyBot, wanted: boolean): readonly [Loaded, () => void] {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'waiting' });
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    setLoaded({ state: 'waiting' });
    loadTexts({ id, slug }).then(
      (texts) => { if (live) setLoaded({ state: 'ok', texts }); },
      (error: unknown) => { if (live) setLoaded({ state: 'failed', error }); },
    );
    return () => {
      live = false;
    };
  }, [id, slug, wanted, turn]);
  return [loaded, () => setTurn((n) => n + 1)];
}

/** One fold. What it holds is made only while it is open; until the texts are there it waits. */
function Fold({ title, ready, onOpen, children }: { title: string; ready: boolean; onOpen: () => void; children: () => ReactNode }) {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  return (
    <Disclosure
      part
      title={title}
      isExpanded={open}
      onExpandedChange={(on) => {
        if (on) onOpen();
        setOpen(on);
      }}
    >
      {!open ? null : ready ? children() : <Spinner label={t('details.loading')} />}
    </Disclosure>
  );
}

export function Details({ bot }: { bot: ReadyBot }) {
  const t = useStrings(strings);
  const own = useStrings(ownStrings);
  const [wanted, setWanted] = useState(false);
  // Resolve a file only in this template's published programs.
  const [file, showFile, closeFile] = useDrawerParam('program');
  const [drawer] = useSearchParam('drawer');
  const [loaded, retry] = useTexts(bot, wanted || file !== undefined);
  const texts = loaded.state === 'ok' ? loaded.texts : null;
  const fold = { ready: texts !== null, onOpen: () => setWanted(true) };
  // The person has not answered anything yet: an answer's place says which question fills it.
  const shown = (text: string | undefined) => filled(text ?? '', `~/bots/${bot.slug}`, (id) => {
    const question = bot.ask.find((q) => q.id === id);
    return question && t('details.answer', { question: question.text });
  });
  const files = texts?.files ?? [];
  const program = drawer === 'add' ? undefined : files.find((f) => f.name !== PLAYBOOK && f.name === file);
  return (
    <AnatomySection id="ready-details" title={t('details')} description={own('details.all')} state={loaded.state === 'failed' ? { kind: 'failed', error: loaded.error, onRetry: retry } : { kind: 'ready' }}>
      <Stack gap={4}>
        {/* Who made it, which version, and what it was tested with, never only that it was: on another model it can answer otherwise. */}
        <Facts
          label={t('details')}
          items={[
            { label: own('job'), value: roleOf(bot) },
            { label: t('details.version'), value: `${own('made', { version: bot.version, name: bot.author.name })}${bot.measured?.passed ? ` ${t('tested')}` : ''}` },
          ]}
        />
        <div>
          <Fold title={t('details.instructions')} {...fold}>{() => <MarkdownViewer framed label={fileOf(bot, 'instructions')} source={shown(texts?.instructions)} />}</Fold>
          <Fold title={t('details.limits')} {...fold}>{() => <MarkdownViewer framed label={fileOf(bot, 'limits')} source={shown(texts?.limits)} />}</Fold>
          <Fold title={t('details.first')} {...fold}>{() => <MarkdownViewer framed label={fileOf(bot, 'first-message')} source={inTheirLanguage(shown(texts?.firstMessage))} />}</Fold>
          <Fold title={t('details.playbook')} {...fold}>{() => <MarkdownViewer framed label={PLAYBOOK} source={shown(files.find((f) => f.name === PLAYBOOK)?.text)} />}</Fold>
          <Fold title={t('details.programs')} {...fold}>
            {() => <ItemList label={t('details.programs')} items={files.filter((f) => f.name !== PLAYBOOK).map((f) => ({ id: f.name, title: f.name, mono: true, leading: 'file-code', onOpen: () => showFile(f.name) }))} />}
          </Fold>
        </div>
      </Stack>
      <Drawer overlayId="bots-ready-program" resizeKey="bots-ready-program" size="lg" sign="terminal" subtitle={bot.title} isOpen={program !== undefined} onOpenChange={(on) => { if (!on) closeFile(); }} title={program?.name ?? ''}>
        {program && <CodeBlock code={program.text} label={program.name} lang="ts" exact />}
      </Drawer>
    </AnatomySection>
  );
}

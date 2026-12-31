// The person's own themes and dashboards (core/hubThemes.ts), under Theme in the settings. Only with __HUB_DESIGNER__ on,
// and in the browser: the terminal draws none.
// - Each row says where it is shown, whether it is on, and why one that is on is not drawn.
// - Deleting asks nothing: the theme moves to "Deleted", where it can be brought back. Only taking it out for good asks.
// - What went wrong stands in one line over the list, with the way on; an unknown outcome is only read again.
// - A file holds the look and layout, never what stands behind a dashboard's own data. One that is added is a draft
//   until the person uses it.
import {
  bringThemeBack, deleteTheme, deleteThemeForGood, hostEnv, pickTheme, refreshHubThemes, renameTheme, repairThemes, save, startUsingTheme, themeFromFile, themeToFile, undoTheme, useHubThemes, useThemeOn,
  type KeepWhy, type KeptAnswer, type ListedAnswer,
} from '@core';
import { ActionMenu, Band, Button, ConfirmDialog, Drawer, DrawerCancel, FileButton, Form, OutcomeBanner, RowNote, SettingGroup, SettingRow, StatusPill, TextButton, TextField, useStrings, type MenuAction } from '@kit';
import { useState } from 'react';
import strings from './myThemes.strings.en.json';

type Entry = NonNullable<ReturnType<typeof useHubThemes>['list']>['entries'][number];
type Answer = KeptAnswer | ListedAnswer;
type Why = KeepWhy | 'noBefore' | 'fileSize' | 'fileKind' | 'fileNewer' | 'fileRefused';
interface Trouble { readonly why: Why; readonly error?: unknown; readonly again?: () => Promise<Answer> }
const FILE_WHY = { size: 'fileSize', kind: 'fileKind', newer: 'fileNewer', refused: 'fileRefused' } as const;

const WORDS = {
  changed: 'err.changed', room: 'err.room', full: 'err.room', many: 'err.many', right: 'err.right', unknown: 'err.unknown', unlisted: 'err.unknown', failed: 'err.failed', gone: 'err.gone',
  name: 'err.name', newer: 'err.newer', broken: 'err.broken', noBefore: 'err.noBefore', fileSize: 'err.fileSize', fileKind: 'err.fileKind', fileNewer: 'err.newer', fileRefused: 'err.fileRefused',
} as const satisfies Record<Why, keyof typeof strings>;
const PLACE = { beside: 'place.beside', screen: 'place.screen', home: 'place.home' } as const;
const RENAME = 'own-theme-rename';
/** The longest name a theme can have (kit/theme/schema.ts NAME_MAX). */
const NAME_MAX = 32;

/** The list of the person's own themes; nothing in a Hub without them, and in the terminal. */
export function MyThemes() {
  if (!__HUB_DESIGNER__ || hostEnv().browserPage !== true) return null;
  return <List />;
}

function List() {
  const t = useStrings(strings);
  const k = useHubThemes();
  const on = useThemeOn();
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [renaming, setRenaming] = useState<Entry | null>(null);
  const [ending, setEnding] = useState<Entry | null>(null);
  const readOnly = k.s === 'newer';
  const locked = k.busy || readOnly;
  const live = (k.list?.entries ?? []).filter((e) => e.gone === null);
  const deleted = (k.list?.entries ?? []).filter((e) => e.gone !== null).sort((a, b) => b.gone! - a.gone!);
  const isOn = (e: Entry) => on.word === `own:${e.id}`;

  /** Runs one change and says what went wrong. */
  const run = async (what: () => Promise<Answer>, name: Partial<Record<KeepWhy, Why>> = {}): Promise<boolean> => {
    const r = await what();
    setTrouble(r.ok ? null : { why: name[r.why] ?? r.why, error: r.error, ...(r.again ? { again: r.again } : {}) });
    return r.ok;
  };
  const use = async (e: Entry) => {
    if (e.draft && !(await run(() => startUsingTheme(e.id)))) return;
    if (e.place !== 'home') return;
    const r = await pickTheme(`own:${e.id}`);
    setTrouble(r === 'on' ? null : { why: r });
  };
  const download = async (e: Entry) => {
    setTrouble(null);
    const f = await themeToFile(e);
    if (f.ok) save(f.name, [f.text], { maxBytes: 1024 * 1024, type: 'application/json' });
    else setTrouble({ why: f.why, error: f.error });
  };
  const add = async (file: File | undefined) => {
    if (!file) return;
    setTrouble(null);
    const r = await themeFromFile(file);
    if ('file' in r) setTrouble({ why: FILE_WHY[r.file] });
    else await run(() => Promise.resolve(r));
  };

  const menu = (e: Entry): MenuAction[] => [
    { id: 'rename', label: t('rename'), opens: true, isDisabled: locked, onAction: () => setRenaming(e) },
    { id: 'undo', label: t('undo'), description: t('undo.help'), isDisabled: locked, onAction: () => void run(() => undoTheme(e.id), { gone: 'noBefore' }) },
    { id: 'download', label: t('download'), description: t('download.help'), onAction: () => void download(e) },
    { id: 'delete', label: t('delete'), tone: 'danger', isDisabled: locked, onAction: () => void run(() => deleteTheme(e.id)) },
  ];

  if (k.s === 'idle') return null;
  const again = trouble?.again;
  const missed = k.list?.entries.find(isOn);
  const chooser = <FileButton label={t('add')} accept=".json,application/json" size="sm" isDisabled={locked || k.s === 'broken' || k.s === 'right'} onFiles={(files) => void add(files[0])} />;
  return (
    <>
      {k.s === 'failed' && <Band tone="warn" size="table" error={k.error} actions={<TextButton onPress={() => void refreshHubThemes()}>{t('again')}</TextButton>}>{t('state.failed')}</Band>}
      {k.s === 'right' && <Band size="table">{t('state.right')}</Band>}
      {k.s === 'newer' && <Band size="table">{t('state.newer')}</Band>}
      {k.s === 'broken' && (
        <Band
          /* noDetails: the list was read and is not a list; no request failed */
          tone="warn"
          size="table"
          actions={<TextButton isDisabled={k.busy} onPress={() => void run(repairThemes)}>{t('repair')}</TextButton>}
        >
          {t('state.broken')}
        </Band>
      )}
      {trouble && !again && <Band tone="warn" size="table" error={trouble.error}>{t(WORDS[trouble.why])}</Band>}
      {/* Check again only looks at what is there, and lists a theme that was stored. */}
      {trouble && again && <OutcomeBanner kind="pending" body={t(WORDS[trouble.why])} error={trouble.error} checking={k.busy} onCheck={() => void run(again)} />}
      <SettingGroup title={t('title')}>
        {/* The one that is on and is not drawn: said here, for it may have no row of its own any more. */}
        {on.why && (
          <SettingRow
            label={t('on')}
            help={t(on.why === 'newer' ? 'why.newer' : on.why === 'broken' ? 'why.broken' : on.why === 'failed' ? 'why.failed' : 'why.missing')}
            data-own-theme-why={on.why}
          >
            {missed && <StatusPill tone="neutral">{missed.name}</StatusPill>}
          </SettingRow>
        )}
        {live.map((e) => (
          <SettingRow
            key={e.id}
            label={e.name}
            data-own-theme={e.id}
            actions={
              <>
                {e.draft || (e.place === 'home' && !isOn(e)) ? (
                  <Button size="sm" isDisabled={locked} onPress={() => void use(e)}>
                    {t('use')}
                  </Button>
                ) : null}
                <ActionMenu items={menu(e)} label={t('more', { name: e.name })} about={{ name: e.name }} size="sm" />
              </>
            }
          >
            <StatusPill tone="neutral">{t(PLACE[e.place])}</StatusPill>
            {e.draft ? <StatusPill tone="neutral">{t('draft')}</StatusPill> : isOn(e) && !on.why ? <StatusPill tone="ok">{t('on')}</StatusPill> : null}
          </SettingRow>
        ))}
        <SettingRow label={t('add.label')} help={t('add.help')} actions={chooser} />
      </SettingGroup>
      {live.length === 0 && <RowNote>{t('none')}</RowNote>}
      {deleted.length > 0 && (
        <SettingGroup title={t('deleted.title')}>
          {deleted.map((e) => (
            <SettingRow
              key={e.id}
              label={e.name}
              data-own-theme-deleted={e.id}
              actions={
                <>
                  <Button size="sm" isDisabled={locked} onPress={() => void run(() => bringThemeBack(e.id))}>
                    {t('back')}
                  </Button>
                  <Button size="sm" tone="danger" isDisabled={locked} onPress={() => setEnding(e)}>
                    {t('forGood')}
                  </Button>
                </>
              }
            />
          ))}
        </SettingGroup>
      )}
      {deleted.length > 0 && <RowNote>{t('deleted.help')}</RowNote>}
      {renaming && <Rename key={renaming.id} entry={renaming} busy={k.busy} onClose={() => setRenaming(null)} />}
      <ConfirmDialog
        overlayId="own-theme-for-good"
        isOpen={ending !== null}
        onOpenChange={(o) => { if (!o) setEnding(null); }}
        title={t('forGood.title', { name: ending?.name ?? '' })}
        body={t('forGood.body')}
        confirmLabel={t('forGood')}
        tone="danger"
        busy={k.busy}
        onConfirm={() => {
          const e = ending;
          if (e) void run(() => deleteThemeForGood(e.id)).then(() => setEnding(null));
        }}
      />
    </>
  );
}

function Rename({ entry, busy, onClose }: { entry: Entry; busy: boolean; onClose: () => void }) {
  const t = useStrings(strings);
  const [name, setName] = useState(entry.name);
  const [why, setWhy] = useState<KeepWhy | null>(null);
  const submit = async () => {
    if (name.trim() === entry.name) return onClose();
    const r = await renameTheme(entry.id, name);
    if (r.ok) onClose();
    else setWhy(r.why);
  };
  return (
    <Drawer
      overlayId="own-theme-rename"
      resizeKey="own-theme-rename"
      isOpen
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={t('rename')}
      size="sm"
      height="fit"
      dirty={name !== entry.name}
      busy={busy}
      footer={
        <>
          <DrawerCancel />
          <Button variant="primary" type="submit" form={RENAME} busy={busy}>
            {t('save')}
          </Button>
        </>
      }
    >
      <Form id={RENAME} busy={busy} onSubmit={() => void submit()}>
        <TextField label={t('name')} value={name} onChange={(v) => { setName([...v].slice(0, NAME_MAX).join('')); setWhy(null); }} focusOnError errorMessage={why ? t(why === 'name' && name.trim() === '' ? 'err.noName' : WORDS[why]) : undefined} />
      </Form>
    </Drawer>
  );
}

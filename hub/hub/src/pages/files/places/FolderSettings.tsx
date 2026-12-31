// The settings of a storage that is open as a folder (Manage, Settings): three at once, the rest under More. They are read when the
// window opens, only what was changed is sent, and the program waits for files on their way before it switches.
import { refusal, subjectOf, useRunner } from '@core';
import { Button, Checkbox, Drawer, EmptyState, HeldBand, MoreSettings, Outcome, Select, Stack, StatusPill, SettingRow, formatBinaryBytes, useStrings, type OutcomeLike } from '@kit';
import { useEffect, useState } from 'react';
import type { FilesComputer } from '../data';
import { SETTINGS_LOCK, useChangeSettings, useFolderSettings } from '../storage/data';
import { SETTINGS, changedOf, choicesOf, spanOf, type FolderSettings as Values, type Setting } from '../storage/folderSettings';
import type { Mount } from '../storage/logic';
import type { NamedComputer } from '../storage/ways';
import strings from './folderSettings.strings.en.json';

type Key = Exclude<keyof typeof strings, `span.${string}`>;
/** Refusals with a reason the person can act on; every other one speaks the kit's words. */
const WHY: Readonly<Record<string, Key>> = { MOUNT_UPDATE_IN_PROGRESS: 'busy', MOUNT_BUSY: 'busy', VFS_CONFIG_UNSUPPORTED_BACKEND: 'unsupported', DEDICATED_VFS_LIMIT: 'limit' };

/** `why`: what keeps it from being changed now. */
export function FolderSettingsRow({ c, m, name, why, isOpen, ask }: { c: FilesComputer; m: Mount; name: string; why: string | undefined; isOpen: boolean; ask: (open: boolean) => void }) {
  const t = useStrings(strings);
  const [saved, setSaved] = useState(false);
  useEffect(() => setSaved(false), [m.id]);
  return (
    <>
      <SettingRow label={t('row')} help={t('help', { name: c.name })} actions={<Button size="sm" {...(why ? { isDisabled: true, disabledReason: why } : {})} onPress={() => { setSaved(false); ask(true); }}>{t('go')}</Button>}>
        {saved ? <StatusPill plain dot tone="ok">{t('done')}</StatusPill> : null}
      </SettingRow>
      <FolderSettingsWindow c={c} m={m} name={name} isOpen={isOpen && !why} onClose={() => ask(false)} onSaved={() => { ask(false); setSaved(true); }} />
    </>
  );
}

/** The window alone: the terminal opens it from a row's menu (reach/more.term.tsx). */
export function FolderSettingsWindow({ c, m, name, isOpen, onClose, onSaved }: { c: NamedComputer; m: Mount; name: string; isOpen: boolean; onClose: () => void; onSaved: () => void }) {
  const t = useStrings(strings);
  const read = useFolderSettings(c, m.id, isOpen);
  const change = useRunner(useChangeSettings(), {
    lock: SETTINGS_LOCK,
    pick: (i) => i.computer === c.id && i.mount === m.id,
    vars: (i) => ({ ...subjectOf(c), mount: String(i.mount ?? ''), label: String(i.label ?? ''), sent: (i.sent ?? {}) as Values }),
  });
  const [picked, setPicked] = useState<Values>({});
  const [saved, setSaved] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- opened, closed or another folder: nothing chosen before stays
  useEffect(() => { setPicked({}); change.reset(); }, [isOpen, m.id]);
  const was = read.isError ? null : read.data?.settings ?? null;
  const now: Values = { ...was, ...picked };
  const sent = was ? changedOf(was, now) : {};
  const dirty = Object.keys(sent).length > 0;
  const save = async () => {
    if (!dirty || change.held) return;
    const r = await change.run({ ...subjectOf(c), mount: m.id, label: name, sent });
    if (r.outcome === 'done') { setPicked({}); setSaved(true); }
  };
  // Closed once nothing chosen is left: until then the window counts as unsaved and would stay.
  const closing = saved && !change.busy && Object.keys(picked).length === 0;
  useEffect(() => { if (closing) { setSaved(false); onSaved(); } }, [closing]); // eslint-disable-line react-hooks/exhaustive-deps

  const word = (s: Setting, v: string | number): string => {
    if (v === 0 && `${s.key}.0` in strings) return t(`${s.key}.0` as Key);
    if (s.kind === 'mode') return t(`mode.${v}` as Key);
    if (s.kind === 'bytes') return formatBinaryBytes(Number(v)); // the program counts these in 1024s
    if (s.kind === 'seconds') { const x = spanOf(Number(v)); return t(`span.${x.unit}`, { count: x.count }); }
    return String(v);
  };
  const field = (s: Setting) => {
    const v = now[s.key];
    // A setting the program did not say is not shown, so it can't be sent by mistake.
    if (v === undefined) return null;
    if (s.kind === 'yes') return <Checkbox key={s.key} label={t(s.key)} description={t('read_only.help', { name: c.name })} isSelected={v === true} onChange={(on) => setPicked((x) => ({ ...x, [s.key]: on }))} isDisabled={change.busy} />;
    return (
      <Select key={s.key} label={t(s.key, { name: c.name })} value={String(v)} isDisabled={change.busy}
        options={choicesOf(s, was?.[s.key]).map((o) => ({ value: String(o), label: word(s, o) }))}
        onChange={(o) => setPicked((x) => ({ ...x, [s.key]: s.kind === 'mode' ? o : Number(o) }))} />
    );
  };
  const failed = change.outcome && change.outcome.kind !== 'done' && !change.held ? change.outcome : undefined;
  const why = failed?.code ? WHY[failed.code] : undefined;
  return (
    <Drawer sign="folder" overlayId="files-folder-settings" resizeKey="files-folder-settings" height="fit" size="md"
      isOpen={isOpen}
      onOpenChange={(o) => { if (!o && !change.busy) onClose(); }}
      title={t('title', { name })}
      busy={change.busy}
      dirty={dirty && !change.held}
      guardParams={['win', 'sel', 'tab', 'place', 'a', 'acid']}
      {...(was && !change.held ? {
        safe: t('safe'),
        primary: <Button variant="primary" busy={change.busy} isDisabled={!dirty} onPress={() => void save()}>{t(change.busy ? 'saving' : 'save')}</Button>,
        ...(failed ? { outcome: why ? <Outcome outcome={{ ...failed, message: t(why, { name: c.name }) } as OutcomeLike} /> : <Outcome outcome={failed} error={refusal(failed)} /> } : {}),
      } : {})}
    >
      {change.held ? (
        <HeldBand overlayId="files-folder-settings-dismiss" text={t('held', { name })} readOnly={!!change.elsewhere} onCheck={async () => { if (await change.check()) onSaved(); }} attempt={change.hold} onDismiss={change.dismiss} />
      ) : was ? (
        <Stack gap={4}>
          {SETTINGS.filter((s) => !s.more).map(field)}
          <MoreSettings title={t('more')}><Stack gap={4}>{SETTINGS.filter((s) => s.more).map(field)}</Stack></MoreSettings>
        </Stack>
      ) : read.isError || (read.data && !read.data.settings) ? (
        <EmptyState size="compact" title={t('none')} action={<Button size="sm" busy={read.isFetching} onPress={() => void read.refetch()}>{t('again')}</Button>} />
      ) : <div style={{ minBlockSize: 200 }} aria-busy="true" />}
    </Drawer>
  );
}

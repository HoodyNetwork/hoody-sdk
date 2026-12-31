// Make it yours: everything about a new computer that has a usual setting, ten fields in five places with a menu beside them. Each
// entry says what is set now, so one reads the whole of it at a glance and opens only what should be different.
//   What is on it         Hoody Kit, Developer kit, Hoody AI
//   Start and power       Autostart, RAM disk, Virtual machine
//   SSH key               the key, with the help to get or make one
//   Realms                the realms it is added to (only where there is one to add)
//   Notes and variables   the note, the environment variables
// Every place stays mounted, so a key made here and not saved yet is still there after a look at another place. On a phone the
// menu is a list by itself: one step in, one step back. In a narrow terminal the list stays open and the chosen place opens under its
// entry, so every entry shows its value and its fault.
import { PanelSections, PickerPanel, RealmHelp, SettingGroup, SettingRow, SettingsForm, SettingSwitch, Stack, TextField, useStrings, type PanelSection } from '@kit';
import type { ReactNode } from 'react';
import { type CreateForm, kvmShared, noRamdisk, parseEnv } from '../../create-logic';
import strings from '../../strings.en.json';
import type { Realm, Server } from '../../types';
import { RealmDot } from '../Bits';
import { EnvEditor } from '../EnvEditor';
import layout from '../EnvInputs.module.css';
import { CreateAiHelp } from '../HoodyAiHelp';
import { SshKeyHelp } from '../SshKeyHelp';
import { SshTip } from '../ssh/SshTip';

export type Place = 'software' | 'start' | 'ssh' | 'realms' | 'words';

/** The place a field of the second step stands in. */
export const PLACE_OF = { kvm: 'start', ssh: 'ssh', comment: 'words', env: 'words' } as const satisfies Record<string, Place>;

/** What each place is called, in the menu and over a phone's window. */
export const PLACE_TITLE = { software: 'create.two.on', start: 'create.two.start', ssh: 'create.ssh', realms: 'create.realms', words: 'create.two.words' } as const satisfies Record<Place, keyof typeof strings>;

export function Places({ web, isOpen, place, onPlace, onSteps, form, patch, errors, server, picked, realms, hostName, typeSsh, sshRefusals, busy, onKit }: {
  web: boolean;
  isOpen: boolean;
  /** None: on a phone the list shows. */
  place: Place | undefined;
  onPlace: (place: Place) => void;
  onSteps: (steps: boolean) => void;
  form: CreateForm;
  patch: (p: Partial<CreateForm>) => void;
  /** What is wrong, in words, by field. */
  errors: (field: string) => string | undefined;
  /** The server it runs on, and the one picked, which may have no room any more. */
  server: Server | undefined;
  picked: Server | undefined;
  /** The realms that can be added; the one it lands in is always there and not among them. */
  realms: readonly Realm[];
  /** The realm it lands in, '' for none. */
  hostName: string;
  typeSsh: (text: string) => void;
  /** How many private keys the key's field refused: each gives it a new editor. */
  sshRefusals: number;
  busy: boolean;
  onKit: (on: boolean) => void;
}) {
  const t = useStrings(strings);
  const ramdisk = form.ramdisk && !noRamdisk(server);
  const chosen = realms.filter((r) => form.realms.includes(r.id));
  const vars = parseEnv(form.env).count;
  const list = (words: readonly (string | false)[], none: string) => words.filter(Boolean).join(', ') || none;
  const realmsLabel = t(hostName ? 'create.realmsMore' : 'create.realms');
  const items: PanelSection<Place>[] = [
    { id: 'software', icon: 'apps', label: t('create.two.on'), summary: list([form.hoodyKit && t('create.hoodyKit'), form.devKit && t('create.devKit'), form.ai && t('create.ai')], t('create.now.bare')) },
    { id: 'start', icon: 'bolt', label: t('create.two.start'), summary: list([form.autostart && t('create.autostart'), ramdisk && t('create.ramdisk'), form.kvm && t('create.kvm')], t('create.now.off')), fault: errors('kvm') && t('create.checkKvm') },
    { id: 'ssh', icon: 'key', label: t('create.ssh'), summary: t(form.ssh.trim() ? 'create.now.key' : 'create.now.none'), fault: errors('ssh') && t('create.checkSsh') },
    ...(realms.length > 0 ? [{ id: 'realms' as const, icon: 'realm' as const, label: realmsLabel, summary: list(chosen.map((r) => r.name), t('create.now.none')) }] : []),
    { id: 'words', icon: 'notes', label: t('create.two.words'), summary: list([!!form.comment.trim() && t('create.comment'), vars > 0 && t('create.now.vars', { count: vars })], t('create.now.none')), fault: errors('comment') ? t('create.checkComment') : errors('env') && t('create.checkEnv') },
  ];
  const at = (id: Place, children: ReactNode) => <div hidden={place !== id}><SettingsForm>{children}</SettingsForm></div>;
  return (
    <PanelSections label={t('create.mine')} selectedKey={place} items={items} compact={web ? 'steps' : 'accordion'} onSteps={onSteps} onSelect={onPlace} hidden={!isOpen}>
      <>
        {at('software', (
          <SettingGroup variant="field" label={t('create.two.on')}>
            {/* What each one installs is the row's own help, read as the switch's description: an info button's
                hover tooltip never opens on a phone's tap. */}
            <SettingSwitch label={t('create.hoodyKit')} help={t('create.hoodyKitHelp')} isSelected={form.hoodyKit} onChange={onKit} />
            <SettingSwitch label={t('create.devKit')} help={t('create.devKitHelp')} isSelected={form.devKit} onChange={(v) => patch({ devKit: v, devKitTouched: true })} />
            {/* The sign opens how programs use Hoody AI (a popover, a sheet on a phone): the row's help stays one line. */}
            <SettingSwitch label={t('create.ai')} help={t('create.aiHelp')} info={<CreateAiHelp />} isSelected={form.ai} onChange={(v) => patch({ ai: v })} />
          </SettingGroup>
        ))}
        {at('start', (
          <SettingGroup variant="field" label={t('create.two.start')}>
            <SettingSwitch label={t('create.autostart')} help={t('create.autostartHelp')} isSelected={form.autostart} onChange={(v) => patch({ autostart: v })} />
            {/* Off on a rented server, which has none. The choice itself stays, for a server picked after it. */}
            <SettingSwitch label={t('create.ramdisk')} help={noRamdisk(server) ? `${t('create.ramdiskHelp')} ${t('ramdisk.rented')}` : t('create.ramdiskHelp')} isSelected={ramdisk} isDisabled={noRamdisk(server)} onChange={(v) => patch({ ramdisk: v })} />
            {/* KVM needs a bare-metal server: on shared hardware (a free slice, a paid plan's server) it cannot be turned on,
                and says why. Already on (picked before the server), it can still be turned off. */}
            <SettingSwitch data-create-row="kvm" label={t('create.kvm')} help={errors('kvm') ?? (kvmShared(picked) ? t('create.error.kvmShared') : t('create.kvmHelp'))} isSelected={form.kvm} isDisabled={!form.kvm && kvmShared(picked)} onChange={(v) => patch({ kvm: v })} />
          </SettingGroup>
        ))}
        {at('ssh', (
          <SettingGroup variant="field" label={t('create.g.access')}>
            <SettingRow below data-create-row="ssh" label={t('create.ssh')} align="start">
              <Stack gap={2}>
                {web && form.hoodyKit ? <SshTip /> : null}
                {/* The key is optional: Hoody Terminal opens in the browser without one (the web says so above, SshTip). That
                    terminal comes with the Hoody kit, so with the kit off the line is left out (no help line promises a browser terminal without it). */}
                <TextField key={sshRefusals} focusOnError={sshRefusals > 0} aria-label={t('create.ssh')} multiline rows={3} mono value={form.ssh} onChange={typeSsh} errorMessage={errors('ssh')} spellCheck="false" autoComplete="off" description={t(form.hoodyKit && !web ? 'create.sshOptional' : 'create.sshHelp')} />
                {/* No address yet: SshKeyHelp says the Connect tab shows it once the computer exists. A key made in the
                    browser is named for the computer; downloading it puts its public line in the field above. The form
                    closes once the computer is made, so the steps for the file stand in the help. While sending, the
                    field is locked: it would change a text the body already holds. */}
                <SshKeyHelp inFold computer={form.name} isDisabled={busy} value={form.ssh} saveLabel={t('create.go')} onKey={typeSsh} />
              </Stack>
            </SettingRow>
          </SettingGroup>
        ))}
        {/* Offered as soon as there is one realm to add, also in All realms with a single realm. */}
        {realms.length > 0 ? at('realms', (
          // No name of its own: the list in it is a group of that name already, and it would be read twice.
          <SettingGroup variant="field">
            <SettingRow below label={realmsLabel} info={<RealmHelp about="computer" none={hostName} />} align="start">
              <PickerPanel
                label={realmsLabel}
                mode="multi"
                items={realms.map((r) => ({
                  id: r.id,
                  label: r.name,
                  // Only where every realm has its number: one alone reads as if the others were empty.
                  facts: realms.every((x) => typeof x.computers === 'number') ? t('realmsd.count', { count: r.computers ?? 0 }) : undefined,
                  lead: <RealmDot color={r.color} />,
                }))}
                value={chosen.map((r) => r.id)}
                onChange={(ids) => patch({ realms: ids })}
                // A long realm list keeps its height: about six rows show, the rest scroll inside.
                maxRows={6}
              />
            </SettingRow>
          </SettingGroup>
        )) : null}
        {at('words', (
          <>
            <SettingGroup variant="field" label={t('create.two.words')}>
              <SettingRow below data-create-row="comment" label={t('create.comment')} help={t('create.commentHelp')} align="start">
                {(ids) => <TextField aria-label={t('create.comment')} aria-describedby={ids.helpId} multiline rows={2} value={form.comment} onChange={(v) => patch({ comment: v })} placeholder={t('create.commentPlaceholder')} errorMessage={errors('comment')} />}
              </SettingRow>
            </SettingGroup>
            <div className={layout.inputs} data-create-row="env"><EnvEditor value={form.env} onChange={(v) => patch({ env: v })} error={errors('env')} /></div>
          </>
        ))}
      </>
    </PanelSections>
  );
}

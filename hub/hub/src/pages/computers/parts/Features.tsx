// The Overview's Features section: every per-computer feature the Hoody API keeps, one row each, listed whether it is
// on or off, with one line that says what it does.
//   - The Hoody Kit and the developer kit are chosen when the computer is made: a row with On or Off, never a switch.
//   - Hoody AI, the RAM disk and Autostart are switches (features.ts): one change each, held when its
//     outcome is unknown; turning the RAM disk off is confirmed first. A rented server (bare metal) has no RAM disk: the
//     switch is off there and says so, whatever the row says; a server whose kind is not known keeps the row's own value.
//   - KVM is the VMs page's flow (its links: the same lock, proof and words as its "This computer" section). The row is
//     always shown. On a server that is not bare metal the switch still takes a press, and the press opens a dialog
//     that says why KVM is not offered there; nothing is sent. A server whose kind is not known is never called shared:
//     the row says it could not be checked and the API decides.
// A value the computer's row does not give is "Not known", never Off. `ramdisk_scope` is not offered here.
import {
  Band, Button, ConfirmDialog, Dialog, HeldBand, Icon, SettingGroup, SettingRow, SettingSwitch, StatusPill, followPageLink, useGo, usePageLink,
  useStrings,
} from '@kit';
import { computersList, hostEnv, isFramed, lookAgain, settlingOf, useComputersAll, useCore, useSettling } from '@core';
import { useWindowRequest } from './DetailView.windows';
import { useCallback, useRef, useState } from 'react';
import { links as billingLinks } from '../../billing/links';
import { KvmDialog, KvmOutcome, kvmAction, kvmFactsOfRow, kvmHeldKey, kvmStrings, useKvmFlow, type KvmAction, type KvmFlow, type KvmTarget } from '../../vms/links';
import { useCaps, useComputers } from '../data';
import { useFeatureFlow, type FeatureFlow } from '../features';
import { expiredOf, featureValue, needsConfirm, toggleBlock, type Toggle, type ToggleBlock } from '../features-logic';
import strings from '../strings.en.json';
import type { Computer, Project } from '../types';
import { HoodyAiHelp, HoodyAiTip } from './HoodyAiHelp';
import { Line, Lines, SwitchLine } from './inside/settings/Line';
import settingsWords from './inside/settings/strings.en.json';
import { sharedWithMe } from './projectPerms.logic';
import { Part } from './wall/Part';


type T = ReturnType<typeof useStrings<typeof strings>>;

const onWeb = () => hostEnv().browserPage === true;

/** Show the available features and which ones the owner can change. */
export function Features({ c, projects }: { c: Computer; projects?: readonly Project[] | undefined }) {
  const t = useStrings(strings);
  const th = useStrings(settingsWords);
  const caps = useCaps();
  const account = useCore().account;
  const canWrite = caps === 'all' || caps.has('computers.update');
  // Only the project's owner may change a computer's settings. Blocked here only when the projects list proves the
  // project is someone else's; a project it does not hold, or one with no owner named, leaves the switches live.
  const project = projects?.find((p) => p.id === c.project_id);
  const notOwner = project ? sharedWithMe(project, account) : false;
  const kvmBlock = toggleBlock({ expired: expiredOf(c), canWrite, framed: isFramed() });
  const block = toggleBlock({ expired: expiredOf(c), canWrite, framed: isFramed(), notOwner });
  // The Overview's computer is a row of the page's own computers read (data.ts useComputers), a different cache from
  // core's list: both are read again after an answer, so the switch shows what the change left.
  const page = useComputers();
  const pageRead = useRef(page.refetch);
  pageRead.current = page.refetch;
  const reread = useCallback(() => {
    void computersList.invalidate();
    void pageRead.current();
  }, []);
  // The newest row of the computer shown: the confirm judges it again when pressed.
  const shown = useRef(c);
  shown.current = c;
  const flow = useFeatureFlow(reread, (id, feature) => (shown.current.id === id ? featureValue(shown.current, feature) : null), block !== null);
  const a = flow.ask;
  // KVM is the VMs page's change: its own refusals are the API's to give, so the owner rule is not applied to it here.
  const kvm = useKvm(c, reread);
  // A link can ask about a change only when this switch requires confirmation.
  useWindowRequest('ramdisk-off', projects === undefined, (suffix) => {
    if (suffix || block !== null || kvm.rented || a || featureValue(c, 'ramdisk') !== true) return;
    if (needsConfirm('ramdisk', false)) flow.press({ id: c.id, name: c.name }, 'ramdisk', false);
  });
  useWindowRequest('kvm-change', !kvm.view, (suffix) => {
    const target = kvm.view?.target;
    if (suffix || !target || kvmBlock !== null || kvm.flow.sending(target.id) || kvm.flow.held(target.id)) return;
    const action = kvmAction(target.facts);
    if (action.kind === 'turn' && action.step !== 'wait' && (action.step === 'stopFirst' || !action.want)) {
      kvm.flow.press(target);
    }
  });
  const software = (
    <>
      <MadeWith c={c} id="hoody_kit" t={t} />
      <MadeWith c={c} id="dev_kit" t={t} />
      <FeatureSwitch c={c} feature="ai" block={block} flow={flow} t={t} />
    </>
  );
  const machine = (
    <>
      <FeatureSwitch c={c} feature="ramdisk" block={block} flow={flow} t={t} none={kvm.rented ? t('ramdisk.rented') : undefined} />
      <FeatureSwitch c={c} feature="autostart" block={block} flow={flow} t={t} />
      <KvmRow c={c} k={kvm} block={kvmBlock} t={t} />
    </>
  );
  // In the browser the card is the frame: one list of lines, each explained behind its "?".
  return (
    <Part id="features" title={onWeb() ? th('has') : t('feat.title')} note={onWeb() ? undefined : t('feat.about', { name: c.name || t('computer.this') })}>
      {onWeb() ? <Lines>{software}{machine}</Lines> : (
        <>
          <SettingGroup title={t('create.g.software')}>{software}</SettingGroup>
          <SettingGroup title={t('create.g.machine')}>{machine}</SettingGroup>
        </>
      )}
      <KvmAfter c={c} k={kvm} block={kvmBlock} t={t} />
      <FeatureHeld c={c} feature="ai" flow={flow} t={t} overlayId="computers-feature-held-dismiss-ai" />
      <FeatureHeld c={c} feature="ramdisk" flow={flow} t={t} overlayId="computers-feature-held-dismiss-ramdisk" />
      <FeatureHeld c={c} feature="autostart" flow={flow} t={t} overlayId="computers-feature-held-dismiss-autostart" />
      <ConfirmDialog sign="disk"
        isOpen={a !== null}
        onOpenChange={(open) => { if (!open) flow.cancel(); }}
        overlayId="computers-feature-ask"
        tone="danger"
        title={a ? t('feat.ask.ramdiskOff.title', { name: a.name }) : ''}
        body={a ? t('feat.ask.ramdiskOff.body') : undefined}
        confirmIcon="stop"
        confirmLabel={t('feat.ask.ramdiskOff.go')}
        onConfirm={flow.confirm}
        busy={flow.confirming}
      />
    </Part>
  );
}

/** On, Off, or Not known, as a read-only value. */
function StateValue({ value, t }: { value: boolean | null; t: T }) {
  if (value === null) return <>{t('feat.unknown')}</>;
  // A dot and the word: a fact of the row, never a boxed chip.
  return <StatusPill plain dot tone={value ? 'ok' : 'neutral'}>{t(value ? 'feat.on' : 'feat.off')}</StatusPill>;
}

/** A feature chosen when the computer is made: the section's own line says so, once for both rows. Its state is a fact, not
 *  a control, so it stands beside the name and never alone under the help. */
function MadeWith({ c, id, t }: { c: Computer; id: 'hoody_kit' | 'dev_kit'; t: T }) {
  const value = featureValue(c, id);
  const th = useStrings(settingsWords);
  if (onWeb()) {
    return <Line name={t(`feat.${id}`)} tip={`${t(`feat.${id}.help`)} ${th('made')}`}><StateValue value={value} t={t} /><Icon name="lock" size="sm" /></Line>;
  }
  return (
    <SettingRow
      label={<>{t(`feat.${id}`)}{'\u2002'}<StatusPill plain dot tone={value ? 'ok' : 'neutral'}>{value === null ? t('feat.unknown') : value ? t('feat.on') : t('feat.off')}</StatusPill></>}
      help={t(`feat.${id}.help`)}
    />
  );
}

const helpWith = (help: string, block: ToggleBlock | null, t: T) => (block ? `${help} ${t(`feat.why.${block}`)}` : help);

/** `none`: why this computer's server has no such feature. The switch is then off and takes no press. */
function FeatureSwitch({ c, feature, block, flow, t, none }: { c: Computer; feature: Toggle; block: ToggleBlock | null; flow: FeatureFlow; t: T; none?: string | undefined }) {
  useSettling();
  const settling = settlingOf(c, feature), unsure = flow.held(c.id, feature);
  // Where the person put it, until the computer's own row says it; a refused press goes back and says why.
  const own = featureValue(c, feature);
  const value = none !== undefined ? false : own === null ? null : settling ? settling.value === true : unsure ? unsure.on : own;
  const label = t(`feat.${feature}`);
  const help = none ? `${t(`feat.${feature}.help`)} ${none}` : helpWith(t(`feat.${feature}.help`), block, t);
  // Hoody AI: a `?` beside the label explains how programs use it (base URL, the computer- key, an example).
  const info = feature === 'ai' ? <HoodyAiHelp /> : undefined;
  if (onWeb()) {
    const ask = feature === 'ai' ? <HoodyAiTip about={label} text={help} /> : undefined;
    if (value === null) return <Line name={label} tip={help} help={ask}><StateValue value={null} t={t} /></Line>;
    const out = flow.held(c.id, feature);
    const last = out ? null : flow.result(c.id, feature);
    return (
      <SwitchLine name={label} tip={help} help={ask} on={value}
        isDisabled={none !== undefined || block !== null || out !== null || flow.sending(c.id, feature)}
        reason={none ?? (block ? t(`feat.why.${block}`) : undefined)}
        onChange={(on) => flow.press({ id: c.id, name: c.name }, feature, on)} outcome={last?.outcome} error={last?.error} />
    );
  }
  if (value === null) {
    return (
      <SettingRow label={label} help={help} info={info}>
        <StateValue value={null} t={t} />
      </SettingRow>
    );
  }
  const held = flow.held(c.id, feature);
  const result = held ? null : flow.result(c.id, feature);
  return (
    <SettingSwitch
      label={label}
      help={help}
      info={info}
      isSelected={value}
      isDisabled={none !== undefined || block !== null || held !== null || flow.sending(c.id, feature)}
      onChange={(on) => flow.press({ id: c.id, name: c.name }, feature, on)}
      outcome={result?.outcome}
      error={result?.error}
    />
  );
}

/** A switch's change whose outcome is not known yet: Check again or Stop tracking, under the group. Each feature names
 *  its own overlay (no two of the page share one). */
function FeatureHeld({ c, feature, flow, t, overlayId }: { c: Computer; feature: Toggle; flow: FeatureFlow; t: T; overlayId: string }) {
  useSettling();
  const held = flow.held(c.id, feature);
  const settling = settlingOf(c, feature);
  if (!held && settling?.late) return (
    <Band size="table" actions={<Button size="sm" onPress={() => void lookAgain(c.id, feature)}>{t('held.check')}</Button>}>
      {t(settling.value === true ? 'feat.late.on' : 'feat.late.off', { what: t(`feat.${feature}`), name: c.name })}
    </Band>
  );
  if (!held) return null;
  return (
    <HeldBand
      overlayId={overlayId}
      text={t(held.on ? 'feat.held.on' : 'feat.held.off', { what: t(`feat.${feature}`), name: c.name })}
      readOnly={!held.own}
      attempt={held.hold}
      onCheck={() => flow.check(c.id, feature)}
      onDismiss={() => flow.dismiss(c.id, feature)}
    />
  );
}

/** The KVM flow of the VMs page for this computer, read by its row and by what follows the group. The facts come from
 *  core's computers list (the list its confirm reads again); null when the list does not show this computer, or not
 *  whether KVM is on. `why`: the computer the "needs a bare-metal server" dialog is open for. `rented`: the list proves
 *  that this computer is on a rented bare-metal server. */
interface KvmParts {
  flow: KvmFlow;
  view: KvmView | null;
  rented: boolean;
  why: string | null;
  setWhy: (id: string | null) => void;
}

interface KvmView {
  target: KvmTarget;
  /** Not a bare-metal server: the press opens the dialog; nothing is sent. */
  shared: boolean;
  /** Another refusal the VMs rules give before any request (expired, a server that allows no VMs). */
  refused: Exclude<Extract<KvmAction, { kind: 'blocked' }>['reason'], 'shared'> | null;
  /** KVM changes only while the computer is stopped or running. */
  waiting: boolean;
}

function useKvm(c: Computer, reread: () => void): KvmParts {
  const flow = useKvmFlow(reread);
  const all = useComputersAll();
  const [why, setWhy] = useState<string | null>(null);
  const listed = all.rows?.find((r) => r.id === c.id);
  const facts = listed ? kvmFactsOfRow(listed) : null;
  const action = facts ? kvmAction(facts) : null;
  const view: KvmView | null = !facts || !action || action.kind === 'none' ? null : {
    target: { id: facts.id, name: c.name, facts },
    shared: action.kind === 'blocked' && action.reason === 'shared',
    refused: action.kind === 'blocked' && action.reason !== 'shared' ? action.reason : null,
    waiting: action.kind === 'turn' && action.step === 'wait',
  };
  useWindowRequest('machine-', !all.rows, (request) => {
    if (request === 'virtual' && view?.shared) setWhy(c.id);
  });
  return { flow, view, rented: facts?.kind === 'bare_metal', why, setWhy };
}

/** The KVM row of the group. On shared hardware the switch takes the press and opens the dialog; nothing is sent. */
function KvmRow({ c, k, block, t }: { c: Computer; k: KvmParts; block: ToggleBlock | null; t: T }) {
  const v = k.view;
  if (!v) {
    // The list does not show this computer (or not whether KVM is on): its own row's value, read-only.
    if (onWeb()) return <Line name={t('feat.kvm')} tip={t('feat.kvm.help')}><StateValue value={featureValue(c, 'kvm')} t={t} /></Line>;
    return (
      <SettingRow label={t('feat.kvm')} help={t('feat.kvm.help')}>
        <StateValue value={featureValue(c, 'kvm')} t={t} />
      </SettingRow>
    );
  }
  const { target, shared, refused, waiting } = v;
  const busy = k.flow.sending(target.id) || k.flow.held(target.id) !== null;
  const base = t(target.facts.kvm ? 'feat.kvm.help.on' : 'feat.kvm.help');
  const help = shared ? t('feat.kvm.help.shared')
    : refused === 'notAllowed' ? `${base} ${t('feat.kvm.notAllowed')}`
    : refused === 'expired' ? `${base} ${t('feat.why.expired')}`
    : block ? `${base} ${t(`feat.why.${block}`)}`
    : waiting ? `${base} ${t('feat.kvm.wait')}`
    : target.facts.kind === null && !target.facts.kvm ? `${base} ${t('feat.kvm.kindUnknown')}`
    : base;
  if (onWeb()) {
    return (
      <SwitchLine name={t('feat.kvm')} tip={help} on={target.facts.kvm === true}
        isDisabled={shared ? false : block !== null || busy || refused !== null || waiting}
        reason={refused === 'notAllowed' ? t('feat.kvm.notAllowed') : refused === 'expired' ? t('feat.why.expired') : block ? t(`feat.why.${block}`) : waiting ? t('feat.kvm.wait') : undefined}
        onChange={() => (shared ? k.setWhy(c.id) : k.flow.press(target))} />
    );
  }
  return (
    <SettingSwitch
      label={t('feat.kvm')}
      help={help}
      isSelected={target.facts.kvm === true}
      isDisabled={shared ? false : block !== null || busy || refused !== null || waiting}
      onChange={() => (shared ? k.setWhy(c.id) : k.flow.press(target))}
    />
  );
}

/** What follows the group for KVM: its held band, last refusal, next step (KVM after a stop, or Start computer after
 *  KVM changed), the VMs page's confirm, and the dialog that says why KVM needs a bare-metal server. */
function KvmAfter({ c, k, block, t }: { c: Computer; k: KvmParts; block: ToggleBlock | null; t: T }) {
  const kt = useStrings(kvmStrings);
  const go = useGo();
  const billing = usePageLink('billing');
  const v = k.view;
  if (!v) return null;
  const { flow } = k;
  const { target, shared } = v;
  const facts = target.facts;
  const held = flow.held(target.id);
  const result = flow.result(target.id);
  const next: 'on' | 'off' | 'start' | null = held ? null
    : flow.startOffered(target) ? 'start'
    : result?.outcome === 'done' && result.what === 'stop' && facts.status === 'stopped' && facts.kvm !== result.want ? (result.want ? 'on' : 'off')
    : null;
  const whyOpen = k.why === c.id && shared;
  return (
    <>
      {held && (
        <HeldBand
          overlayId="computers-feature-held-dismiss-kvm"
          text={kt(kvmHeldKey(held.what, held.want), { name: target.name })}
          readOnly={!held.own}
          attempt={held.hold}
          onCheck={() => flow.check(target.id)}
          onDismiss={() => flow.dismiss(target.id)}
        />
      )}
      {!held && result && result.outcome !== 'done' && <KvmOutcome flow={flow} id={target.id} name={target.name} />}
      {next && (
        <Band tone="neutral" actions={next === 'start' ? <Button size="sm" onPress={() => flow.start(target)} isDisabled={block !== null}>{kt('kvm.start')}</Button> : undefined}>
          {kt(next === 'start' ? (facts.kvm ? 'kvm.done.on' : 'kvm.done.off') : next === 'on' ? 'kvm.next.on' : 'kvm.next.off', { name: target.name })}
        </Band>
      )}
      <KvmDialog flow={flow} />
      <Dialog sign="computer"
        isOpen={whyOpen}
        onOpenChange={(open) => { if (!open) k.setWhy(null); }}
        overlayId="computers-feature-kvm-why"
        title={t('feat.kvm.why.title')}
        body={t('feat.kvm.why.body', { name: c.name })}
        primaryLabel={billing ? t('feat.kvm.why.go') : undefined}
        onPrimary={() => {
          k.setWhy(null);
          // The servers view of Billing where this page load serves it, else the page link as given.
          if (billing?.kind === 'hub') go(billingLinks.servers());
          else if (billing) followPageLink(billing, go);
        }}
        cancelLabel={t('feat.kvm.why.close')}
      />
    </>
  );
}

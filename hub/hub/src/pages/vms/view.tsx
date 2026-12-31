// The VMs page: the virtual machines that run inside the computer picked in the top bar.
//
// Two screens (screens.ts): the list (what this computer can run, then its VMs) and one VM. The page asks the VM
// program inside the computer only when VMs can be there at all: never with no computer picked, nor for a computer
// that is stopped, expired or on a shared server (logic.ts wantsVmReads).
//
// While the VMs cannot be shown (parts/gate.ts) the notice says why and the list's place says what to do next
// (parts/Blocked.tsx): the page never ends under "This computer". The reason is said once, in the notice; the next step
// and its action once, in the list's place (on "KVM on computers", which has none, in the notice).
// In a terminal "This computer" follows the list (parts/shape.ts): a terminal's first screen is short, and the list or
// what stands in its place is what the page is for.
// A new part of the page adds one section or one view here.
import { hostEnv, useAgentScopeFacts } from '@core';
import { ActionMenu, AgentHint, Band, Button, ComputerLink, ComputerRequired, Faq, PixelSign, lazyPanel, LinkedComputerPage, matchScreen, SegmentedControl, shutComputerOf, useDrawerParam, useGo, useLinkedComputer, useMedia, usePageLink, useSearchParam, useStringParts, useStrings, useSubPath, useWindow, type MenuAction } from '@kit';
import { Area, LookPage, PageLead, ThingTiles } from '../../kit/look';
import { programViewPath } from '../board/links';
import { links as computers } from '../computers/links';
import { Blocked } from './parts/Blocked';
import { useGate } from './parts/gate';
import { useHost, useVmList } from './data';
import { vmsNotAllowed } from './logic';
import { links } from './links';
import { pageFaq } from './faq';
import { SYSTEMS } from './create-logic';
import { CreateDrawer, SYSTEM_SIGN } from './parts/CreateDrawer';
import { KvmLine, KvmWindow } from './parts/KvmLine';
import { KvmSection } from './parts/KvmSection';
import { VmPage } from './parts/VmPage';
import { VmWindows } from './parts/VmWindows';
import { VmTable } from './parts/VmTable';
import { SCREENS } from './screens';
import strings from './strings.en.json';
import s from './parts/Vm.module.css';

// One VM's screen, Images and KVM on computers load on first use (kit lazyPanel): the VM list, the page's first screen,
// does not carry them (each is its own chunk). Until it arrives a VM's screen is the kit DetailPage in its loading state;
// the two views keep the page's header and view bar.
const VmScreen = lazyPanel(() => import('./parts/VmScreen'), 'VmScreen', { fallback: <VmScreenLoading /> });
const Images = lazyPanel(() => import('./parts/Images'), 'Images');

/** The page's title while the VM's code loads: an address is never echoed as a title (VmScreen names a VM only once it
 *  is known to be one). */
function VmScreenLoading() {
  const t = useStrings(strings);
  return <VmPage header={{ title: t('title') }} state={{ kind: 'loading' }} />;
}

/** A link that names its computer (`?computer=`) shows that one first: the page's changes go to the computer shown. */
export default function VmsView() {
  const t = useStrings(strings);
  const link = useLinkedComputer();
  return link ? <LinkedComputerPage link={link} header={{ title: t('title'), subtitle: t('subtitle.none') }} /> : <VmWindows><Vms /></VmWindows>;
}

function Vms() {
  const screen = matchScreen(useSubPath('/vms'), SCREENS);
  if (screen?.id === 'item') return <VmScreen name={screen.params.name ?? ''} />;
  if (screen?.id === 'list') return <ListScreen />;
  return <NoScreen />;
}

/** An address under /vms that names no screen. */
function NoScreen() {
  const t = useStrings(strings);
  return (
    <VmPage
      header={{ title: t('title') }}
      state={{ kind: 'notHere', title: t('st.noScreen.title'), body: t('st.noScreen.body'), action: { id: 'all-vms', label: t('st.allVms'), href: links.list } }}
    />
  );
}

/** The list screen's views (each a row of the menu; URL key `view`; `vms` leaves the URL clean). */
type ListView = 'vms' | 'images';

function ListScreen() {
  const t = useStrings(strings);
  const host = useHost();
  // The list is read only once the VM program answered what it can do: an unreachable program is not asked for VMs.
  const list = useVmList(host.state.kind === 'ready');
  const gate = useGate(host);
  const agentFacts = useAgentScopeFacts();
  const [viewParam, setView] = useSearchParam('view');
  // On the phone the menu's rows are one sheet away, and the terminal's menu has no row for Images: the views stand under the title there.
  const narrow = useMedia('(width < 768px)');
  const phone = narrow || (hostEnv().browserPage !== true && gate?.kind !== 'shared');
  // Images are not offered on a shared server: its ?view=images shows the VMs view.
  const view: ListView = viewParam === 'images' && gate?.kind !== 'shared' ? 'images' : 'vms';
  // New VM: the drawer is the URL's `new=1`; it is offered where the VM program answers (KVM off included: a VM
  // can be made there, it only cannot start), never on a server that does not allow VMs (KVM can never be turned on).
  const [newParam, openNew, closeNew] = useDrawerParam('new');
  const [agentOpen, setAgentOpen] = useWindow('agent');
  // Leave the standard trigger and its hide preference in charge except on a direct link.
  const hint = <AgentHint page="vms" facts={agentFacts} {...(agentOpen && newParam === undefined ? { isOpen: true, onOpenChange: setAgentOpen } : {})} />;
  const go = useGo();
  const board = usePageLink('board');
  const computerPage = usePageLink('computers');
  const { handle, name } = host;
  const tp = useStringParts(strings);
  const on = name ? <ComputerLink name={name} {...(handle ? { handle } : {})} /> : undefined;
  const tools: MenuAction[] = [];
  if (handle) {
    if (board && host.state.kind === 'ready') {
      tools.push({ id: 'terminal', label: t('host.terminal'), description: name, onAction: () => go(programViewPath({ handle, program: 'terminal', session: 1 })) });
    }
    if (computerPage) {
      if (host.state.kind === 'ready') tools.push({ id: 'desktop', label: t('host.desktop'), description: name, onAction: () => go(computers.desktop(handle)) });
      tools.push({ id: 'computer', label: t('tab.settings'), description: name, onAction: () => go(computers.item(handle)) });
    }
  }
  const notAllowed = host.facts.kind === 'ok' && vmsNotAllowed(host.facts.facts);
  const canCreate = !gate && host.state.kind === 'ready' && !notAllowed;
  // What the computer's own row says: the blocked list names turning KVM on as the first step only when it is off.
  const kvmOff = host.facts.kind === 'ok' && host.facts.facts.kvm === false;
  // The page's questions (faq.ts), its guide in long form, under every view.
  const { items } = pageFaq(t, list.rows?.length === 1 ? list.rows[0]!.name : undefined);
  if (host.state.kind === 'none') return <ComputerRequired state="none" header={{ title: t('title'), subtitle: t('subtitle.none'), actions: hint }} />;
  return (
    <>
    <LookPage>
      <PageLead
        title={t(view === 'vms' ? 'title' : `view.${view}`)}
        why={view === 'images' ? tp('images.lead', { name: on ?? t('computer.this') }) : on ? tp('subtitle', { name: on }) : t('subtitle.none')}
        scene="vms"
        sign={view === 'images' ? 'disk' : 'vm'}
        tabs={phone ? (
          <SegmentedControl<ListView>
            label={t('views.label')}
            value={view}
            onChange={(v) => setView(v === 'vms' ? undefined : v)}
            items={(['vms', ...(gate?.kind === 'shared' ? [] : ['images'] as const)] as const).map((id) => ({ id, label: t(`view.${id}`) }))}
          />
        ) : undefined}
        // The empty card owns New VM, but only while it is drawn: a failed refresh of an empty list replaces it with the
        // stale band, so the lead keeps New VM then.
        action={canCreate && view === 'vms' && (list.rows?.length !== 0 || list.failed) ? <Button variant="primary" icon="plus" onPress={() => openNew('1')}>{t('create.open')}</Button> : undefined}
        more={
          <>
            {tools.length > 0 ? <ActionMenu items={tools} label={t('kvm.col.computer')} /> : null}
            {hint}
          </>
        }
      />
      {
        // The band carries the reason with its Details, only when the computer's answer has some: the next step and its
        // action are the list's place (Blocked), said once. Access rules that keep the Hub out are said whole there.
        gate?.error && shutComputerOf(gate.error) === null ? (
          <Band tone={gate.tone} error={gate.error}>
            {gate.text}
          </Band>
        ) : null
      }
      {view === 'vms' ? (
        // Each over the full width: the machines, the next one by its system in one row, the room for more.
        <>
          <Area className={s.machines} title={t('area.machines')} count={gate ? undefined : list.rows?.length || undefined}>
            {gate
              ? <Blocked gate={gate} what="vms" name={host.name} kvmOff={kvmOff} />
              : <VmTable host={host} list={list} onNew={canCreate ? () => openNew('1') : undefined} notAllowed={notAllowed} />}
          </Area>
          {/* The next machine starts with its system: New VM opens with it picked. */}
          {canCreate && (
            <Area title={t('area.next')}>
              <ThingTiles
                label={t('area.next')}
                items={SYSTEMS.map((k) => ({ id: k, name: t(`create.system.${k}`), words: t(`next.${k}`), mark: <PixelSign name={SYSTEM_SIGN[k]} size={24} />, onPress: () => openNew(k) }))}
              />
            </Area>
          )}
          {/* The same element with and without the area above it: stopping the computer to change KVM takes that one away, and
              KvmSection must still know then what was asked for ("press the switch again"). */}
          <Area key="room" title={t('host.room')} foot={<KvmLine onAll={() => setView('kvm')} />}><KvmSection host={host} covered={viewParam === 'kvm'} /></Area>
        </>
      ) : gate
          ? <Area title={t('view.images')}><Blocked gate={gate} what="images" name={host.name} kvmOff={kvmOff} /></Area>
          // Keyed by the computer: an image change still out for one computer never updates another's section.
          : <Images key={`${host.target?.project.id ?? '-'}/${host.target?.container.id ?? '-'}`} host={host} onMake={canCreate ? (image, system) => openNew(`${system}.${image}`) : undefined} />}
      <Faq faq={{ items }} />
    </LookPage>
    <KvmWindow isOpen={viewParam === 'kvm'} onClose={() => setView(undefined)} />
    <CreateDrawer isOpen={newParam !== undefined && canCreate} system={SYSTEMS.find((k) => k === newParam?.split('.')[0])} image={/\.([0-9a-f]{64})$/.exec(newParam ?? '')?.[1]} host={host} list={list} onClose={closeNew} onMade={(name) => go(links.item(name), { replace: true })} />
    </>
  );
}

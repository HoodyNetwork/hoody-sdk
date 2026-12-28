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
import { useAgentScopeFacts } from '@core';
import { AgentHint, Band, Button, ComputerRequired, DetailPage, lazyPanel, LinkButton, LinkedComputerPage, matchScreen, useDrawerParam, useGo, useLinkedComputer, useSearchParam, useStrings, useSubPath } from '@kit';
import { Blocked } from './parts/Blocked';
import { useGate } from './parts/gate';
import { useHost, useVmList } from './data';
import { vmsNotAllowed } from './logic';
import { links } from './links';
import { pageFaq } from './faq';
import { CreateDrawer } from './parts/CreateDrawer';
import { KvmSection } from './parts/KvmSection';
import { HOST_AFTER_LIST } from './parts/shape';
import { VmTable } from './parts/VmTable';
import { SCREENS } from './screens';
import strings from './strings.en.json';

// One VM's screen, Images and KVM on computers load on first use (kit lazyPanel): the VM list, the page's first screen,
// does not carry them (each is its own chunk). Until it arrives a VM's screen is the kit DetailPage in its loading state;
// the two views keep the page's header and view bar.
const VmScreen = lazyPanel(() => import('./parts/VmScreen'), 'VmScreen', { fallback: <VmScreenLoading /> });
const Images = lazyPanel(() => import('./parts/Images'), 'Images');
const KvmTab = lazyPanel(() => import('./parts/KvmTab'), 'KvmTab');

/** The page's title while the VM's code loads: an address is never echoed as a title (VmScreen names a VM only once it
 *  is known to be one). */
function VmScreenLoading() {
  const t = useStrings(strings);
  return <DetailPage header={{ title: t('title') }} state={{ kind: 'loading' }} />;
}

/** A link that names its computer (`?computer=`) shows that one first: the page's changes go to the computer shown. */
export default function VmsView() {
  const t = useStrings(strings);
  const link = useLinkedComputer();
  return link ? <LinkedComputerPage link={link} header={{ title: t('title'), subtitle: t('subtitle.none') }} /> : <Vms />;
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
    <DetailPage
      header={{ title: t('title') }}
      state={{ kind: 'notHere', title: t('st.noScreen.title'), body: t('st.noScreen.body'), action: { id: 'all-vms', label: t('st.allVms'), href: links.list } }}
    />
  );
}

/** The list screen's views (the layout's view bar, URL key `view`; `vms` leaves the URL clean). */
type ListView = 'vms' | 'images' | 'kvm';

function ListScreen() {
  const t = useStrings(strings);
  const host = useHost();
  // The list is read only once the VM program answered what it can do: an unreachable program is not asked for VMs.
  const list = useVmList(host.state.kind === 'ready');
  const gate = useGate(host);
  const agentFacts = useAgentScopeFacts();
  const [viewParam, setView] = useSearchParam('view');
  // Images are not offered on a shared server: its ?view=images shows the VMs view.
  const view: ListView = viewParam === 'kvm' ? 'kvm' : viewParam === 'images' && gate?.kind !== 'shared' ? 'images' : 'vms';
  const views = {
    label: t('views.label'),
    items: [
      { id: 'vms' as const, label: t('view.vms') },
      ...(gate?.kind === 'shared' ? [] : [{ id: 'images' as const, label: t('view.images') }]),
      { id: 'kvm' as const, label: t('view.kvm') },
    ],
    value: view,
    onChange: (v: ListView) => setView(v === 'vms' ? undefined : v),
  };
  // New VM: the drawer is the URL's `new=1`; it is offered where the VM program answers (KVM off included: a VM
  // can be made there, it only cannot start), never on a server that does not allow VMs (KVM can never be turned on).
  const [newParam, openNew, closeNew] = useDrawerParam('new');
  const go = useGo();
  const notAllowed = host.facts.kind === 'ok' && vmsNotAllowed(host.facts.facts);
  const canCreate = !gate && host.state.kind === 'ready' && !notAllowed;
  // What the computer's own row says: the blocked list names turning KVM on as the first step only when it is off.
  const kvmOff = host.facts.kind === 'ok' && host.facts.facts.kvm === false;
  // The page's questions (faq.ts), its guide in long form, under every view.
  const { items } = pageFaq(t);
  if (host.state.kind === 'none') return <ComputerRequired state="none" header={{ title: t('title'), subtitle: t('subtitle.none'), actions: <AgentHint page="vms" facts={agentFacts} /> }} />;
  return (
    <>
    <DetailPage
      header={{
        title: t('title'),
        subtitle: host.name ? t('subtitle', { name: host.name }) : t('subtitle.none'),
        actions: <AgentHint page="vms" facts={agentFacts} />,
        // The empty card owns New VM, but only while it is drawn: a failed refresh of an empty list replaces it with the
        // stale band, so the header keeps New VM then.
        primary: canCreate && view === 'vms' && (list.rows?.length !== 0 || list.failed) ? { label: t('create.open'), icon: 'plus', onPress: () => openNew('1') } : undefined,
      }}
      views={views}
      faq={{ items }}
      notice={
        // On the VMs and Images views the band carries the reason with its Details, only when the computer's answer has
        // some: the next step and its action are the list's place (Blocked), said once. "KVM on computers" has no such
        // place, so there the band is always drawn and keeps its way out.
        gate && (view === 'kvm' || gate.error) ? (
          <Band
            tone={gate.tone}
            error={gate.error}
            actions={view === 'kvm' ? (
              <>
                {gate.recheck ? <Button size="sm" busy={gate.recheck.busy} onPress={gate.recheck.run}>{t('st.check')}</Button> : null}
                {gate.href ? <LinkButton size="sm" href={gate.href}>{gate.kind === 'shared' ? t('st.shared.action') : t('st.openComputers')}</LinkButton> : null}
              </>
            ) : undefined}
          >
            {gate.text}
          </Band>
        ) : undefined
      }
    >
      {view === 'vms' && !HOST_AFTER_LIST && <KvmSection host={host} />}
      {view === 'vms' && !gate && <VmTable host={host} list={list} onNew={canCreate ? () => openNew('1') : undefined} notAllowed={notAllowed} />}
      {/* Keyed by the computer: an image change still out for one computer never updates another's section. */}
      {view === 'images' && !gate && <Images key={`${host.target?.project.id ?? '-'}/${host.target?.container.id ?? '-'}`} host={host} />}
      {view !== 'kvm' && gate && <Blocked gate={gate} what={view} name={host.name} kvmOff={kvmOff} />}
      {view === 'vms' && HOST_AFTER_LIST && <KvmSection host={host} />}
      {view === 'kvm' && <KvmTab />}
    </DetailPage>
    <CreateDrawer isOpen={newParam !== undefined && canCreate} host={host} list={list} onClose={closeNew} onMade={(name) => go(links.item(name), { replace: true })} />
    </>
  );
}

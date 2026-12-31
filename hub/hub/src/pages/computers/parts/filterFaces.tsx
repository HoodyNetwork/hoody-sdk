// What the choices of the Computers page's filters show: a server its machine, country, city and plan, a state its sign, a project and a
// realm their colour, the rest a sign and a word on what it means. Only from what the page has read already.
import { MachineArt, PixelSign, planArt, RealmSign, type FilterOption, type RealmColor, type Translate } from '@kit';
import { projectKey, serverKey, serverLabel, subServerId } from '../logic';
import type page from '../strings.en.json';
import type { Computer, Project, Realm, Server, Subscription } from '../types';
import { serverOf } from './upgrade';

type T = Translate<typeof page>;

const TONE = { running: 'ok', starting: 'soon', stopped: 'off', problems: 'needs' } as const;
export const stateOptions = (t: T): FilterOption[] => (['running', 'starting', 'stopped', 'problems'] as const).map((v) => ({ value: v, label: t(`filter.state.${v}`), tone: TONE[v] }));

export function serverOptions(servers: readonly { key: string; name: string }[], computers: readonly Computer[] | undefined, known: readonly Server[] | undefined, subs: readonly Subscription[] | undefined, t: T): FilterOption[] {
  return servers.map((x) => {
    const on = computers?.find((c) => serverKey(c) === x.key);
    const at: { place: string; cc?: string | undefined } = on ? serverLabel(on) : { place: '' };
    const server = on && serverOf(on, known);
    // The plan it is paid with names the machine; one whose plan is not known keeps the plain sign, never a guess.
    const title = server?.planTitle || subs?.find((x) => subServerId(x) === (server?.id || on?.server_id))?.plan?.title;
    const metal = server?.kind === 'metal';
    const plan = server?.free ? t('filter.plan.free') : metal ? t('srv.group.metal') : title;
    const kind = server?.free ? 'free' : metal ? 'bare' : title ? planArt(title) : null;
    // A server without a name of its own goes by its city: not said twice, unless the flag would have no line to stand in.
    const facts = [x.name.includes(at.place) ? '' : at.place, plan && !x.name.includes(plan) ? plan : ''].filter(Boolean);
    return {
      value: x.key, label: x.name, mark: kind ? <MachineArt kind={kind} /> : <PixelSign name="server" size={32} />,
      ...(at.cc ? { flag: at.cc } : {}),
      facts: facts.length || !at.cc || !at.place ? facts : [at.place],
    };
  });
}

export const projectOptions = (projects: readonly Project[]): FilterOption[] => projects.map((x) => ({ value: projectKey(x), label: x.name, color: x.color ?? '' }));
export const realmOptions = (realms: readonly Realm[]): FilterOption[] => realms.map((r) => ({ value: r.id, label: r.name, mark: <RealmSign color={r.color as RealmColor} /> }));

export const planOptions = (t: T): FilterOption[] => [
  { value: 'free', label: t('filter.plan.free'), mark: <MachineArt kind="free" />, description: t('filter.plan.freeLine') },
  { value: 'paid', label: t('filter.plan.paid'), mark: <MachineArt kind="plus" />, description: t('filter.plan.paidLine') },
];
export const accessOptions = (t: T): FilterOption[] => [
  { value: 'set', label: t('filter.access.set'), mark: <PixelSign name="lock" size={20} />, description: t('filter.access.setLine') },
  { value: 'open', label: t('filter.access.open'), mark: <PixelSign name="web" size={20} />, description: t('filter.access.openLine') },
];

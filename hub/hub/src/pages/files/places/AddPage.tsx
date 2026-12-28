// Add a place: the three ways files come to this computer, each a short list of real things to press. Cloud storage by its most
// used services (the whole list is in the form), a folder of another computer, and the person's own PC.
import { AnatomySection, Button, ItemList, useGo, useSearch, useStrings, type ItemProps, type SectionState } from '@kit';
import type { FilesComputer } from '../data';
import { CHOICES, STORAGE_KINDS, choiceOf, providerOf } from '../storage/providers';
import { choiceLabel } from '../storage/StorageTab';
import storageStrings from '../storage/strings.en.json';
import { homeHref, serviceIcon, tabHref, type Place } from './places.pure';
import strings from './strings.en.json';

/** The services most people have, in the order shown (picker values). */
export const MOST_USED = ['drive', 'dropbox', 'onedrive', 'mega', 's3:AWS', 'box'] as const;
/** What the form opens on for "Another service". */
export const ANY_SERVICE = 's3';

/** One service as a button, for the invitation over an empty home folder. */
export function ServiceButton({ service, onPress }: { service: (typeof MOST_USED)[number]; onPress: (choice: string) => void }) {
  const ts = useStrings(storageStrings);
  const x = choiceOf(service);
  return x ? <Button literal size="sm" icon={serviceIcon(x.type)} chip={false} onPress={() => onPress(service)}>{choiceLabel(ts, x)}</Button> : null;
}

/** After a connect that did not say which connection it made: every storage of the computer, for the person to say. Which is new in
 *  the list proves nothing: another tab, or somebody else, may have connected one meanwhile. */
export function ChooseConnection({ name, places, onChoose }: { name: string; places: readonly Place[]; onChoose: (p: Place) => void }) {
  const t = useStrings(strings);
  // The account first, then what tells it from another one of that account, or how it stands.
  const said = ({ backend, note }: Place): ItemProps['meta'] => {
    const who = backend?.user ?? '';
    return who && note && who !== note ? [who, note] : who || note ? [who || note] : undefined;
  };
  const items = places.filter((p) => p.kind === 'storage' && p.backend).map((p): ItemProps => ({ id: p.key, title: p.name, leading: p.icon, meta: said(p), onOpen: () => onChoose(p) }));
  return (
    <AnatomySection id="places-choose" title={t('choose.title')} description={t('choose.body', { name })} state={{ kind: 'ready' }}>
      <ItemList label={t('choose.title')} items={items} />
    </AnatomySection>
  );
}

/** `onService`: opens the form for a service; `off`: why nothing can be added now; `cloud`: how the read of what is connected went,
 *  said in the services' place when it failed (the computer asks for a password, it is off), with the way out. */
export function AddPage({ others, off, cloud, onService }: { others: readonly FilesComputer[]; off: string | undefined; cloud: SectionState; onService: (choice: string) => void }) {
  const t = useStrings(strings);
  const ts = useStrings(storageStrings);
  const go = useGo();
  const search = useSearch();
  const service = (value: string): ItemProps[] => {
    const x = choiceOf(value);
    if (!x) return [];
    return [{ id: value, title: choiceLabel(ts, x), leading: serviceIcon(x.type), meta: [t(providerOf(x.type)?.token ? 'add.token' : 'add.keys')], ...(off ? {} : { onOpen: () => onService(value) }) }];
  };
  const services: ItemProps[] = [
    ...MOST_USED.flatMap(service),
    ...(CHOICES.length ? [{ id: 'more', title: t('add.more'), leading: 'plus' as const, meta: [t('add.moreNote', { count: STORAGE_KINDS - MOST_USED.length })] as const, ...(off ? {} : { onOpen: () => onService(ANY_SERVICE) }) }] : []),
  ];
  const computers: ItemProps[] = others.map((x) => ({ id: x.id, title: t('add.otherRow', { name: x.name }), leading: 'computer', onOpen: () => go(homeHref(search, x)) }));
  return (
    <>
      <AnatomySection id="places-cloud" title={t('add.cloud')} description={cloud.kind === 'ready' && off ? off : t('add.cloudNote')} state={cloud}>
        <ItemList label={t('add.cloud')} items={services} />
      </AnatomySection>
      {computers.length > 0 ? (
        <AnatomySection id="places-computers" title={t('add.other')} description={t('add.otherNote')} state={{ kind: 'ready' }}>
          <ItemList label={t('add.other')} items={computers} />
        </AnatomySection>
      ) : null}
      <AnatomySection id="places-pc" title={t('add.pc')} state={{ kind: 'ready' }}>
        <ItemList label={t('add.pc')} items={[{ id: 'pc', title: t('add.pcRow'), leading: 'devices', meta: [t('add.pcNote')], onOpen: () => go(tabHref(search, 'pc')) }]} />
      </AnatomySection>
    </>
  );
}

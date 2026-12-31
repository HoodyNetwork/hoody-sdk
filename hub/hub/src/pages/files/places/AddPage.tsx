// Add a place: the three ways files come to this computer, each a short list of real things to press. Cloud storage by its most
// used services (the whole list is in the form), a folder of another computer, and the person's own PC.
import { AnatomySection, Button, ItemList, useComputerChoice, useGo, useSearch, useStrings, type ItemProps, type SectionState } from '@kit';
import { ComputerLetter } from '@kit/data/ComputerRow';
import { ServiceTiles, type ServiceTile } from '../../../kit/data/ServiceTiles';
import { StorageMark } from '../../../kit/data/StorageMark';
import { Area, Rows, ThingRow } from '../../../kit/look';
import { PixelSign } from '../../../kit/PixelSign';
import type { FilesComputer } from '../data';
import { CHOICES, STORAGE_KINDS, choiceOf, providerOf } from '../storage/providers';
import { choiceLabel } from '../storage/StorageTab';
import storageStrings from '../storage/strings.en.json';
import s from './places.module.css';
import { homeHref, tabHref, type Place } from './places.pure';
import strings from './strings.en.json';

/** The services most people have, in the order shown (picker values): five, so with "Another service" the tiles fill whole rows. */
export const MOST_USED = ['drive', 'dropbox', 'onedrive', 'mega', 's3:AWS'] as const;
/** What the form opens on for "Another service": no service, so it asks for one first. */
export const ANY_SERVICE = '';

/** One service as a button, for the invitation over an empty home folder. */
export function ServiceButton({ service, onPress }: { service: (typeof MOST_USED)[number]; onPress: (choice: string) => void }) {
  const ts = useStrings(storageStrings);
  const x = choiceOf(service);
  return x ? <Button literal size="sm" chip={false} onPress={() => onPress(service)}><StorageMark kind={service} size={16} className={s.service} />{choiceLabel(ts, x)}</Button> : null;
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
  const choice = useComputerChoice();
  const services: ServiceTile[] = MOST_USED.flatMap((value) => {
    const x = choiceOf(value);
    return x ? [{ id: value, mark: <StorageMark kind={value} size={32} />, name: choiceLabel(ts, x), line: t(providerOf(x.type)?.token ? 'add.token' : 'add.keys'), isDisabled: !!off }] : [];
  });
  if (CHOICES.length) services.push({ id: ANY_SERVICE, mark: <PixelSign name="plug" size={32} />, name: t('add.more'), line: t('add.moreNote', { count: STORAGE_KINDS - MOST_USED.length }), isDisabled: !!off });
  return (
    <>
      {cloud.kind === 'ready' ? (
        <Area title={t('add.cloud')} note={off ?? t('add.cloudNote')}>
          <ServiceTiles label={t('add.cloud')} layout="beside" items={services} onPress={onService} />
        </Area>
      ) : <AnatomySection id="places-cloud" title={t('add.cloud')} description={t('add.cloudNote')} state={cloud}>{null}</AnatomySection>}
      {others.length > 0 ? (
        <Area title={t('add.other')} note={t('add.otherNote')} className={s.whole}>
          <Rows label={t('add.other')}>
            {others.map((x) => {
              const { state, stateKind, running } = choice(x);
              return <ThingRow key={x.id} mark={<ComputerLetter name={x.name} color={x.color} />} name={t('add.otherRow', { name: x.name })} {...(state ? { state: { tone: stateKind === 'attention' ? 'bad' as const : running ? 'on' as const : 'off' as const, label: state } } : {})} onPress={() => go(homeHref(search, x))} />;
            })}
          </Rows>
        </Area>
      ) : null}
      <Area title={t('add.pc')} className={s.whole}>
        <Rows label={t('add.pc')}>
          <ThingRow sign="laptop" name={t('add.pcRow')} line={t('add.pcNote')} onPress={() => go(tabHref(search, 'pc'))} />
        </Rows>
      </Area>
    </>
  );
}

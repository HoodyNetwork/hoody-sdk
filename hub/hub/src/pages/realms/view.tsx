// The Realms page: all realms (/realms), one of them (/realms/<id>), and New realm, a window over the list (/realms/new).
// Switching to a realm is the shell's (?open_realm=): this page never switches it by itself.
import { BackButton, Button, DetailPage, Faq, followPageLink, matchScreen, NoAccessState, useGo, usePageLink, useShellData, useStrings, useSubPath } from '@kit';
import { Area, EmptyScene, LookPage, PageLead } from '@kit/look';
import { useCan, useRealms } from '@core';
import { pageFaq } from './faq';
import { links } from './links';
import { AllRealms } from './parts/AllRealms';
import { NewRealm } from './parts/NewRealm';
import { OneRealm } from './parts/OneRealm';
import { SCREENS } from './screens';
import strings from './strings.en.json';
import { useRealmWorld } from './account';

export default function RealmsPage() {
  const t = useStrings(strings);
  const go = useGo();
  const shell = useShellData();
  const home = usePageLink('home');
  // A shared-access (token) session never holds 'account': it is in one realm and cannot write the realm names.
  const account = useCan('account');
  const { pinned } = useRealms();
  if (!account || pinned !== null) {
    return (
      <DetailPage header={{ title: t('all.title') }}>
        <NoAccessState
          title={t('pinned.title')}
          body={t('pinned.body')}
          signOut
          {...(!shell.signOut && home ? { action: <BackButton onPress={() => followPageLink(home, go)}>{t('pinned.back')}</BackButton> } : {})}
        />
      </DetailPage>
    );
  }
  return <Realms />;
}

function Realms() {
  const t = useStrings(strings);
  const go = useGo();
  const world = useRealmWorld();
  const screen = matchScreen(useSubPath('/realms'), SCREENS);
  const id = screen?.id === 'one' ? screen.params.id : undefined;
  const room = id === undefined ? undefined : world.rooms?.find((r) => r.id === id);
  const questions = <Faq faq={{ items: pageFaq(t).items }} />;
  if (room) return <OneRealm key={room.id} world={world} room={room} questions={questions} />;
  if (id !== undefined) {
    return world.rooms === null
      ? <DetailPage header={{ title: t('all.title') }} state={{ kind: 'loading' }}>{null}</DetailPage>
      : (
        <LookPage>
          <PageLead title={t('all.title')} sign="office" />
          <Area title={t('one.goneTitle')} flush><EmptyScene scene="computers" title={t('one.gone')} why={t('one.goneBody')} action={<Button onPress={() => go(links.list)}>{t('one.all')}</Button>} /></Area>
        </LookPage>
      );
  }
  return (
    <>
      <AllRealms world={world} questions={questions} />
      {screen?.id === 'new' && <NewRealm onClose={() => go(links.list)} />}
    </>
  );
}

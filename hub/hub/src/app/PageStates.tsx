// The page-level states the router draws in a page's place: not found, a page that failed to load, and a sensitive page
// refused inside a frame (app/pageRouter.tsx).
import { Button, CardScope, EmptyState, ErrorState, Icon, Link, PageFrame, PageHeader, useGo, useStrings } from '@kit';
import { ShellPicture } from '@kit/drawings/ShellPicture';
import kitStrings from '@kit/strings.en.json';
import { openCommandPalette } from '../shell/public';
import s from './PageStates.module.css';

/** Offers a way back from an unknown route. */
export function NotFound() {
  const t = useStrings(kitStrings);
  const go = useGo();
  return (
    // As inside a card, so it draws no frame of its own: the picture stands free on the page.
    <CardScope><div className={s.lost}><EmptyState
      icon="not-found"
      picture={<ShellPicture kind="lost" />}
      title={t('page.notFound.title')}
      body={t('page.notFound.body')}
      action={
        <>
          {/* Opens the search of the bar. */}
          <Button variant="secondary" chip={false} className={s.find} onPress={openCommandPalette}><Icon name="search" size="sm" />{t('search.placeholder')}</Button>
          <Button variant="primary" onPress={() => go('/')}>
            {t('page.notFound.home')}
          </Button>
        </>
      }
    /></div></CardScope>
  );
}

/** Shows the recovery actions for a page that cannot render. Try again loads the Hub anew; `retry`: only the page, where others
 *  stand beside it. */
export function PageError({ retry }: { retry?: () => void }) {
  const t = useStrings(kitStrings);
  return <ErrorState body={t('page.loadError')} onRetry={retry ?? (() => window.location.reload())} />;
}

/** A sensitive page in a framed Hub (the framed lock, app/pageRouter.tsx): nothing of the page loaded; it opens in its own
 *  tab. The page's own title stays the page's h1 (the shell's route focus lands there). */
export function FramedRefused({ title }: { title: string }) {
  const t = useStrings(kitStrings);
  return (
    <PageFrame capped>
      <PageHeader title={title} />
      <EmptyState icon="lock" title={t('page.framed.title')} body={t('page.framed.body')} action={<Link href={window.location.href}>{t('page.framed.open')}</Link>} />
    </PageFrame>
  );
}

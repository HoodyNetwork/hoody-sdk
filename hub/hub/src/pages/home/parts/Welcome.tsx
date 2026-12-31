// The Welcome panel of an account Home saw being onboarded (or one that asked with ?intro=1): a short entry. One value
// line, the first useful action (open the computer) and the tour as the marked way to learn the rest: how
// Hoody fits together and the first steps live in the tour (pages/onboarding). Beside them one drawing: your own computers
// and the Bot that works on them. A panel that came by itself to say that the computer is ready (or starts) shows that
// computer instead. Hide closes it whatever opened it; "What is Hoody?" in the header opens it again.
// While there is no computer yet, it carries one quiet call: a short mono caption and one secondary link button
// carrying the GitHub mark to star the Hoody SDK repository. A plain link: no reward is promised and no count is read.
import { artComputerReady, artComputerStarting, artHoody, Button, Handoff, IntroPanel, LinkButton, useSearchParam, useStrings } from '@kit';
import { hostEnv } from '@core';
import { forwardRef } from 'react';
import { links as computers } from '../../computers/links';
import { links as tour } from '../../onboarding/links';
import type { HomeComputer } from '../data';
import { SDK_REPO } from '../stars';
import strings from '../strings.en.json';
import { Picture } from './Picture';
import { usePageTarget } from './usePageTarget';
import { useWidgetPrefs } from './useWidgetPrefs';
import s from './solid.module.css';

interface Props {
  /** Open the shown computer as the screen's one primary action, as a secondary one (another control on the screen
   *  holds the primary: the Your computer card's Start or Resume, Customize with every card hidden), or not at all
   *  (pick-one: the chooser; an empty realm: Get a computer). */
  openAction: 'primary' | 'secondary' | 'none';
  computer?: Pick<HomeComputer, 'name' | 'handle' | 'displayState'>;
  onHide: () => void;
}

export const Welcome = forwardRef<HTMLElement, Props>(function Welcome({ openAction, computer, onHide }, ref) {
  const t = useStrings(strings);
  const { setFlag } = useWidgetPrefs();
  // Opens the computer (or the list) when this load serves Computers; usePageTarget gives nothing otherwise.
  const open = usePageTarget('computers', computer ? computers.item(computer.handle) : computers.list);
  const tourLink = usePageTarget('onboarding', tour.page);
  // Reopening "What is Hoody?" is always the product introduction, even after the computer arrives.
  const [intro] = useSearchParam('intro');
  const web = hostEnv().browserPage === true;
  const arrival = web && intro !== '1';
  const running = arrival && computer?.displayState === 'running';
  const starting = arrival && computer?.displayState === 'starting';
  return (
    <IntroPanel
      ref={ref}
      labelId="home-welcome-lead"
      eyebrow={running ? t('intro.complete') : starting ? t('intro.progress') : t('intro.reopen')}
      lead={computer && (running || starting) ? t(running ? 'intro.arrived' : 'intro.starting', { name: computer.name }) : t('intro.lead')}
      hide={
        <Button variant="ghost" size="sm" icon="x" aria-label={t('intro.hideLabel')} onPress={onHide}>
          {t('intro.hide')}
        </Button>
      }
      // One thing to say, one drawing: the computer that is ready, the one that starts, or what Hoody is.
      art={running ? artComputerReady : starting ? artComputerStarting : artHoody}
      {...(web && { shot: <Picture name={running || starting ? 'computer' : 'ask'} className={s.beside} /> })}
      // On the web the call is for the wait: with a computer the panel leads to that alone. In a terminal it always stands.
      calloutLine={web && computer ? undefined : t('sdk.line')}
      calloutAction={
        // The GitHub mark leads the label, so the button carries no end glyph. A secondary grey plate keeps the
        // screen's one yellow primary on the setup panel above (Explore the guide) or the page's own main action.
        // Who follows it is not asked again by the star button in the header (StarOffer.tsx), which goes with this click;
        // the click (the middle button's too) and not onPress, as StarButton says.
        <LinkButton variant="secondary" chip={false} icon="github" href={SDK_REPO} onClickCapture={() => setFlag('starHidden')} onAuxClickCapture={(e) => { if (e.button === 1) setFlag('starHidden'); }}>
          {t('sdk.star')}
        </LinkButton>
      }
      actions={
        <>
          {openAction !== 'none' && computer && open ? (
            // It names what it opens. Where the panel already says which computer is ready, "Open" is enough.
            <LinkButton variant={openAction} iconEnd="chevron-right" href={open.href} aria-label={open.asPage ? undefined : t('intro.open', { name: computer.name })}>
              {open.asPage ? t('intro.openPage') : running ? t('intro.openComputer') : t('intro.open', { name: computer.name })}
            </LinkButton>
          ) : null}
          {/* The tour is a web page: on the web this is its link, in the terminal Hub a hand-off line. */}
          {tourLink ? (
            <Handoff size="line" to={tour.page} what={t('intro.tourWhat')} reason={t('intro.tourReason')}>
              <LinkButton variant="secondary" href={tourLink.href} iconEnd="chevron-right">
                {t('intro.tour')}
              </LinkButton>
            </Handoff>
          ) : null}
        </>
      }
    />
  );
});

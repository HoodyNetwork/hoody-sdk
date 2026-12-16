// The Welcome panel of an account Home saw being onboarded (or one that asked with ?intro=1): a short entry. One value
// line, the first useful action (open the computer) and the tour as the marked way to learn the rest: how
// Hoody fits together and the first steps live in the tour (pages/onboarding). Beside them the shown computer on the
// world map: pinned at its server's city (else its country), with a small copy of its card (its name and its state as
// the Computers page words it) and the ways in. Without a computer the map is shown alone. Hide closes it whatever
// opened it; "What is Hoody?" in the header opens it again.
// While the map has no computer on it, it carries one quiet call: a short mono caption and one secondary link button
// carrying the GitHub mark to star the Hoody SDK repository. A plain link: no reward is promised and no count is read.
import { Button, Handoff, IntroPanel, LinkButton, StatusPill, useSearchParam, useStrings, type IconName } from '@kit';
import { hostEnv } from '@core';
import { forwardRef } from 'react';
import { links as computers } from '../../computers/links';
import { links as tour } from '../../onboarding/links';
import type { HomeComputer } from '../data';
import { contextState } from '../logic';
import { mapPlaceOf } from '../mapPins';
import strings from '../strings.en.json';
import { usePageTarget } from './usePageTarget';

interface Props {
  /** Open the shown computer as the screen's one primary action, as a secondary one (another control on the screen
   *  holds the primary: the Your computer card's Start or Resume, Customize with every card hidden), or not at all
   *  (pick-one: the chooser; an empty realm: Get a computer). */
  openAction: 'primary' | 'secondary' | 'none';
  computer?: Pick<HomeComputer, 'name' | 'handle' | 'displayState' | 'country' | 'city'>;
  onHide: () => void;
}

/** The public repository of the Hoody SDK, which is also the CLI. */
export const SDK_REPO = 'https://github.com/HoodyNetwork/hoody-sdk';

/** The card's tiles, as Home's "Your computer" card orders them; the lit Agent tile wears the AI sparkle. */
export const TILES: readonly { id: 'agent' | 'terminal' | 'desktop' | 'files' | 'browser'; icon: IconName }[] = [
  { id: 'agent', icon: 'sparkle' },
  { id: 'terminal', icon: 'terminal' },
  { id: 'desktop', icon: 'display' },
  { id: 'files', icon: 'files' },
  { id: 'browser', icon: 'browser' },
];
/** The ways in drawn over the map: a terminal, the desktop and a chat with the agent (a speech bubble). */
export const WAYS: readonly IconName[] = ['terminal', 'display', 'message'];

export const Welcome = forwardRef<HTMLElement, Props>(function Welcome({ openAction, computer, onHide }, ref) {
  const t = useStrings(strings);
  // Opens the computer (or the list) when this load serves Computers; usePageTarget gives nothing otherwise.
  const open = usePageTarget('computers', computer ? computers.item(computer.handle) : computers.list);
  const tourLink = usePageTarget('onboarding', tour.page);
  const state = computer ? contextState(computer.displayState) : undefined;
  // Reopening "What is Hoody?" is always the product introduction, even after the computer arrives.
  const [intro] = useSearchParam('intro');
  const arrival = hostEnv().browserPage === true && intro !== '1';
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
      computer={
        computer && state
          ? {
              name: computer.name,
              state: <StatusPill tone={state.tone} dot>{t(state.key)}</StatusPill>,
              tiles: TILES.map((tile) => ({ icon: tile.icon, label: t(`intro.tile.${tile.id}`) })),
              place: mapPlaceOf(computer.country, computer.city),
            }
          : undefined
      }
      ways={WAYS}
      calloutLine={t('sdk.line')}
      calloutAction={
        // The GitHub mark leads the label, so the button carries no end glyph. A secondary grey plate keeps the
        // screen's one yellow primary on the setup panel above (Explore the guide) or the page's own main action.
        <LinkButton variant="secondary" chip={false} icon="github" href={SDK_REPO}>
          {t('sdk.star')}
        </LinkButton>
      }
      actions={
        <>
          {openAction !== 'none' && computer && open ? (
            // The computer's name is the user's, any length: the button says Open and its name names the computer (the
            // header above names it too).
            <LinkButton variant={openAction} iconEnd="chevron-right" href={open.href} aria-label={open.asPage ? undefined : t('intro.open', { name: computer.name })}>
              {open.asPage ? t('intro.openPage') : t(running ? 'intro.openComputer' : 'intro.openShort')}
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

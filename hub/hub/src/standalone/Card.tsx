// Card.tsx: the frame of every screen the standalone Hub shows before the Hub itself (FirstRun.tsx, OldFile.tsx),
// drawn like the sign-in page a Hoody serves: the Hoody logo on the page ground, under it one centred card (kit
// CutFrame on --hx-card, at most --auth-card-w) in <main>, the page grid behind, at the page's top end the language
// button and the light / dark switch as one group, and the Hoody bar along the window's bottom edge (SiteBar.tsx; on
// a phone, the end of the page; none on the sign-up screen, `bar`).
//
// The card, top to bottom:
//   - `tabs`: two folder tabs, Sign in and Sign up. The one shown is plain text on the card face; the other is a button
//     on a grey plate (they are two states of this card, not two pages). Only the sign-in form and "Create your
//     account" carry them.
//   - the state's title, the page's one h1 (also in document.title).
//   - `lead`: one muted sentence under the title.
//   - the state's body (`children`), with its one primary directly under its fields.
//   - `base`: the other ways in, on a grey ground that runs from a hairline to the card's end, cut corner included.
//     `or` puts the word "or" as a chip on that hairline (shown with the provider buttons, never alone).
//   - `foot`: the last line ("Don't have an account? Sign up"), edge to edge under a hairline on the same ground.
// Under the card, on a page opened as a file: one quiet line, closing or reloading signs out.
// At the page's top end, with `language`: the language button (the flag and the short code, the kit LanguageMenu with
// a flag on each row) before the light / dark switch, both quiet buttons of one height. In a right-to-left language
// the group is at the top left.
//
// Contract:
//   - The only place a server is named: when this page's link chose another listed server (shared.js standaloneChoice
//     'alt' or 'local'), a warn band in every state says which host this page signs in to, with "Use the built-in
//     server" (the same page without the `hoody` parameter: a new load). The host comes from the choice shared.js made
//     from its own list, never from the address text. A refused link says so once, without the value it named.
//   - Focus: a state with a field focuses its first field (autoFocus there); one without (`focusTitle`) focuses its
//     title whenever the title changes. A link that chose another server (or was refused) has the sign-in card focus
//     its title first (FirstRun.tsx), and the band is the title's description, so the changed context is announced.
//   - Tokens only; the bands sit on the card ground --hx-card (kit Band warn is see-through).
//   - Behind the card, on the page ground, is the page grid with its small "H" marks (HGrid.tsx): decoration, hidden
//     from assistive tech, and no mark touches the column (the logo, the card and the line under it).
//   - The card and what is around it are centred while they fit; the page scrolls when they do not. Only the bar is
//     fixed, and the page's bottom padding is its room, so it never lies over the card. On a phone nothing is fixed:
//     the bar follows the screen in the page (FirstRun.module.css), so the bar and the screen stay side by side here.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { Band, BrandMark, Button, CutFrame, LanguageMenu, TextButton, chooseLanguage, hubLanguage, hubLanguagesBuilt, languageName } from '@kit';
import { LANGUAGE_FLAGS, languageCode } from '@kit/lang';
import { LanguageFlag } from '@kit/pickers/LanguageFlag';
import menuStrings from '@kit/pickers/LanguageMenu.strings.en.json';
import { useStrings } from '@kit/strings';
import type { StandaloneChoice } from '@core/origin';
import { defaultChoiceUrl, hostOf, siteOf } from './boot';
import { fileMemoryState } from './fileMemory';
import s from './FirstRun.module.css';
import { HGrid } from '@app/HGrid';
import { useRootFlag } from '@kit/useRootFlag';
import { SiteBar } from './SiteBar';
import { ThemeSwitch } from './ThemeSwitch';
import strings from './strings.en.json';

/** The card's two tabs: which one is shown, and what the other one's press does. */
export interface CardTabs {
  current: 'sign-in' | 'sign-up';
  onOther: () => void;
}

export interface CardProps {
  title: string;
  /** The link's choice (shared.js standaloneChoice), or null. */
  choice: StandaloneChoice | null;
  /** The Hoody the bar's links belong to, where it is known without a link's choice (the old-file screen: the stored
   *  session's). Default: the choice's. */
  barOrigin?: string | null;
  /** The state has no field: focus goes to the title. */
  focusTitle?: boolean;
  /** Sign in / Sign up, heading the card. */
  tabs?: CardTabs;
  /** One muted sentence under the title. */
  lead?: ReactNode;
  /** The other ways in, on the grey ground under the body. */
  base?: ReactNode;
  /** "or" as a chip on the base's top line. */
  or?: boolean;
  /** The card's last line, edge to edge. */
  foot?: ReactNode;
  /** The file's language button beside the light / dark switch: on the sign-in card only. */
  language?: boolean;
  /** The Hoody bar under the screen (SiteBar.tsx). Default: shown. False on the sign-up screen, which has none. */
  bar?: boolean;
  children: ReactNode;
}

/** The link's choice, when it is not the plain default. */
function ChoiceBand({ choice }: { choice: StandaloneChoice }) {
  const t = useStrings(strings);
  if (choice.asked === 'alt' || choice.asked === 'local') {
    return (
      <Band
        tone="warn" /* noDetails: which server this page signs in to, from this page's own list; nothing was sent */
        actions={<TextButton onPress={() => { window.location.replace(defaultChoiceUrl(window.location.href)); }}>{t('choice.useDefault')}</TextButton>}
      >
        {t('choice.other', { host: hostOf(choice.origin) })}
      </Band>
    );
  }
  if (choice.asked === 'refused') {
    return <Band tone="neutral" /* noDetails: the link asked for a server this page does not list; nothing was sent */>{t('choice.refused', { site: siteOf(choice.origin) })}</Band>;
  }
  return null;
}

/** The language button: the kit menu (a flag on each row) under a quiet trigger that matches the light / dark switch
 *  beside it: the flag and the short code ("FR"), named "Language: Français". A change stores the choice and reloads;
 *  on a page opened as a file it rides in the address (`?lang=`). Nobody is signed in here, so the menu does not ask
 *  first. */
function LanguageWay() {
  const t = useStrings(menuStrings);
  const tag = hubLanguage();
  return (
    <LanguageMenu
      onChange={chooseLanguage}
      placement="bottom end"
      warnsSignOut={false}
      trigger={
        <Button variant="ghost" className={s.languageButton} literal aria-label={t('language.named', { name: languageName(tag) })}>
          <span className={s.language}>
            <LanguageFlag mark={LANGUAGE_FLAGS[tag]} />
            {languageCode(tag)}
          </span>
        </Button>
      }
    />
  );
}

/** The two tabs: the one shown is text (aria-current), the other a button. */
function Tabs({ current, onOther }: CardTabs) {
  const t = useStrings(strings);
  const tab = (id: CardTabs['current'], label: string) =>
    id === current ? (
      <span className={s.tab} aria-current="true" data-tab={id}>{label}</span>
    ) : (
      <AriaButton className={`${s.tab} ${s.tabOther}`} onPress={onOther} data-tab={id}>{label}</AriaButton>
    );
  return (
    <div className={s.tabs}>
      {tab('sign-in', t('tab.signIn'))}
      {tab('sign-up', t('tab.signUp'))}
    </div>
  );
}

export function Card({ title, choice, barOrigin, focusTitle = false, tabs, lead, base, or = false, foot, language = false, bar = true, children }: CardProps) {
  const t = useStrings(strings);
  useRootFlag('data-first-run');
  useRootFlag('data-first-run-bar', bar);
  const heading = useRef<HTMLHeadingElement>(null);
  // The column as state, not a ref: the backdrop is drawn before it and must be given the element once it exists.
  const [column, setColumn] = useState<HTMLDivElement | null>(null);
  const noteId = useId();
  const noted = choice !== null && choice.asked !== 'default';
  useEffect(() => {
    document.title = t('doc.title', { title });
  }, [t, title]);
  useEffect(() => {
    if (focusTitle) heading.current?.focus();
  }, [focusTitle, title]);
  return (
    <>
      <main className={s.screen}>
        <HGrid avoid={column} />
        <div className={s.top}>
          {/* A file built with English only shows no language button. */}
          {language && hubLanguagesBuilt().length > 1 && <LanguageWay />}
          {/* A file whose in-memory storage could not be set up keeps nothing, a theme choice included: no switch. */}
          {fileMemoryState() !== 'failed' && <ThemeSwitch />}
        </div>
        <div ref={setColumn} className={s.column}>
          {/* The Hoody brand (kit BrandMark lg: the 32 px mark and "Hoody"), above the card as on Hoody's own sign-in
              page; the h1 names the place, so it is hidden. */}
          <p className={s.brand} aria-hidden="true">
            <BrandMark size="lg" hub={false} />
          </p>
          <CutFrame className={s.frame} innerClassName={s.card} data-signin-card="">
            {tabs && <Tabs {...tabs} />}
            <div className={s.face}>
              <h1 ref={heading} tabIndex={-1} className={s.title} aria-describedby={noted ? noteId : undefined}>
                {title}
              </h1>
              {lead && <p className={s.lead}>{lead}</p>}
              {noted && choice && (
                <div id={noteId}>
                  <ChoiceBand choice={choice} />
                </div>
              )}
              {children}
            </div>
            {base && (
              <div className={s.base}>
                {or && (
                  <p className={s.or}>
                    <span>{t('or')}</span>
                  </p>
                )}
                {base}
              </div>
            )}
            {foot && <div className={s.foot}>{foot}</div>}
          </CutFrame>
          {fileMemoryState() === 'on' && <p className={s.note}>{t('file.notice')}</p>}
        </div>
      </main>
      {bar && <SiteBar origin={barOrigin ?? choice?.origin ?? null} />}
    </>
  );
}

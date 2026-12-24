// The language choice: a menu of the Hub's languages (kit/lang.ts), each under its own name, the current one checked.
// A language the caller does not mark available (a build that holds no translations) stays in the list and in the
// arrow-key order, says why once at the top of the menu, and choosing it does nothing. Its own trigger is a button showing the current
// language; a host with its own row (the account menu) passes `trigger={null}`, an anchor and the open state.
// On a Hub opened as a file a change of language signs out (the reload it takes empties the page's memory): the menu
// asks first there.
import { useState, type ReactElement, type RefObject } from 'react';
import { Button, type ButtonProps } from '../controls/Button';
import { languageChangeSignsOut } from '../chooseLanguage';
import { HUB_LANGUAGES, LANGUAGE_FLAGS, hubLanguage, hubLanguagesBuilt, languageCode, languageName } from '../lang';
import { ConfirmDialog } from '../overlays/Dialog';
import { ActionMenu } from '../overlays/Menu';
import { useIsPhone } from '../overlays/shared';
import { useStrings } from '../strings';
import { LanguageFlag, LanguageMark } from './LanguageFlag';
import strings from './LanguageMenu.strings.en.json';

export interface LanguageMenuProps {
  /** The tags that can be chosen; every other language shows as coming soon. Default: the languages this build holds. */
  available?: readonly string[];
  /** The tag of the language shown as chosen. Default: the Hub's language. */
  current?: string;
  /** Called with the tag of an available language other than the current one (chooseLanguage). */
  onChange?: (code: string) => void;
  /** `null` with `anchor` and `isOpen`: no button of its own (ActionMenu `trigger`). */
  trigger?: ReactElement | null;
  /** Target for navigation or positioning. */
  anchor?: RefObject<Element | null>;
  /** Whether the surface is open. */
  isOpen?: boolean;
  /** Receive a request to open or close. */
  onOpenChange?: (open: boolean) => void;
  /** Preferred position relative to the trigger. */
  placement?: 'bottom start' | 'bottom end' | 'top start' | 'top end';
  /** `false` where nobody is signed in (the one-file Hub's sign-in card): the menu does not ask before a change that,
   *  on a Hub opened as a file, signs out. */
  warnsSignOut?: boolean;
  /** The menu's own trigger as a small button: the flag and the short code ("FR"), named "Language: FR Français"
   *  (the code it shows is part of its name, so it can be called by what is read on it). */
  compact?: boolean;
}

/** Choose the language for the Hub. */
export function LanguageMenu({ available = hubLanguagesBuilt(), current = hubLanguage(), onChange, trigger, anchor, isOpen, onOpenChange, placement = 'bottom start', warnsSignOut = true, compact = false }: LanguageMenuProps) {
  const t = useStrings(strings);
  const open = (tag: string) => tag === current || available.includes(tag);
  const waiting = HUB_LANGUAGES.some((l) => !open(l.tag));
  // A Hub opened as a file keeps its sign-in in memory: the reload a new language takes signs out there, so it is asked.
  const [asked, setAsked] = useState<string | null>(null);
  const signsOut = warnsSignOut && languageChangeSignsOut();
  // The phone tray carries the menu's name as its title: the list is named, with no second "Language" heading under it.
  const tray = useIsPhone();
  return (
    <>
      <ActionMenu
        label={t('language.title')}
        placement={placement}
        trigger={trigger === undefined ? <LanguageButton current={current} compact={compact} /> : trigger}
        {...(anchor ? { anchor } : {})}
        {...(isOpen !== undefined ? { isOpen } : {})}
        {...(onOpenChange ? { onOpenChange } : {})}
        items={[
          {
            id: 'language',
            ...(tray ? { name: t('language.title') } : { label: t('language.title') }),
            select: 'one',
            current,
            ...(waiting ? { note: t('language.note') } : {}),
            items: HUB_LANGUAGES.map((l) => ({
              id: l.tag,
              label: l.name,
            picture: <LanguageFlag mark={LANGUAGE_FLAGS[l.tag]} />,
              isDisabled: !open(l.tag),
              onAction: () => {
                // The language in use can be chosen too: the choice is then kept as the person's own (chooseLanguage).
                if (signsOut && l.tag !== current) setAsked(l.tag);
                else onChange?.(l.tag);
              },
            })),
          },
        ]}
      />
      {signsOut && (
        <ConfirmDialog
          overlayId="language-file-reload"
          isOpen={asked !== null}
          onOpenChange={(o) => { if (!o) setAsked(null); }}
          title={t('language.fileTitle', { name: languageName(asked ?? current) })}
          body={t('language.fileBody')}
          confirmLabel={t('language.fileConfirm')}
          onConfirm={() => {
            const tag = asked;
            setAsked(null);
            if (tag) onChange?.(tag);
          }}
        />
      )}
    </>
  );
}

/** The menu's own trigger: the current language under its own name, named "Language: English"
 *  (`compact`: "Language: EN English"). What the menu gives its trigger (the terminal menu hands it the opener as `onPress`) goes on to the button. */
function LanguageButton({ current, compact, ...rest }: { current: string; compact: boolean; onPress?: ButtonProps['onPress'] }) {
  const t = useStrings(strings);
  const name = languageName(current);
  if (compact) {
    return (
      <Button {...rest} variant="secondary" chip={false} literal aria-label={t('language.named', { name: `${languageCode(current)} ${name}` })} nameTooltip>
        <LanguageMark tag={current} />
      </Button>
    );
  }
  return (
    <Button {...rest} iconEnd="chevron-down" literal aria-label={t('language.named', { name })}>
      {name}
    </Button>
  );
}

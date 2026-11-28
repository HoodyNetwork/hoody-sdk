// ThemeSwitch.tsx: the light / dark button at the top end of the standalone Hub's sign-in screens (Card.tsx), as on
// Hoody's own sign-in page: the moon shows in light, the sun in dark, and aria-pressed says dark.
//
// Contract:
//   - It writes the Hub's own theme choice (shell/prefs.ts: hub_theme_v1, light or dark), so the Hub opens in the
//     theme picked here. A page opened as a file keeps it for the page's life only, like everything else it stores.
//   - One kit IconButton, named "Dark theme"; no menu and no System entry (the Hub's account menu has that).
import { IconButton } from '@kit';
import { useStrings } from '@kit/strings';
import { useShellPrefs } from '@shell/prefs';
import strings from './strings.en.json';

export function ThemeSwitch() {
  const t = useStrings(strings);
  const { theme, setTheme } = useShellPrefs();
  const dark = theme === 'dark';
  return <IconButton icon={dark ? 'sun' : 'moon'} label={t('theme.dark')} variant="ghost" pressed={dark} tooltipPlacement="start" onPress={() => { setTheme(dark ? 'light' : 'dark'); }} />;
}

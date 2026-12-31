// The three pages of Settings as a row of links below their title: the same row as in Automations and Knowledge (place/LinkRow.tsx).
import { hostEnv } from '@core';
import { RailSubnav, useContainerNarrow, usePathname, useStrings } from '@kit';
import type { ReactNode } from 'react';
import { usePlacesInMenu } from '../menu/shown';
import { GROUPS, PANE_MIN_PAGE, screenOf } from '../parts/Pane.pure';
import pane from '../parts/Pane.strings.en.json';
import { LinkRow } from '../place/LinkRow';

/** The row for a page's head, or nothing where the Hub's menu shows the same three rows: one list of them per screen. */
export function useSettingsTabs(): ReactNode {
  const narrow = useContainerNarrow(PANE_MIN_PAGE);
  const inMenu = usePlacesInMenu();
  return inMenu && !narrow ? undefined : <SettingsTabs />;
}

function SettingsTabs() {
  const t = useStrings(pane);
  const current = screenOf('settings', usePathname());
  const screens = GROUPS.settings.map((x) => ({ id: x.id as string, href: x.href, label: t(`settings.${x.id}`), current: x.id === current }));
  // The terminal's strip wraps, and says which one is open apart from its name.
  if (hostEnv().browserPage !== true) return <RailSubnav label={t('settings.label')} strip items={screens} />;
  return <LinkRow label={t('settings.label')} screens={screens} />;
}

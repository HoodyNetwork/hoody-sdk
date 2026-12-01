// The Home Shortcuts card in the terminal: one key and its label per line (the web's grid of equal tiles does not fit a
// card a few dozen cells wide: its keys were squeezed into narrow columns, "Sh/ow/th/is"). A key is drawn bold with no
// brackets around it: brackets are what a pressable control wears here, and the sidebar's own key "[" inside them read
// as a broken box. All shortcuts sits on the card's title line, away from the keys.
import { TextButton, Widget, openShortcutsSheet, useShortcuts, useStrings } from '@kit';
import strings from '../strings.en.json';
import { CUSTOMIZE_KEY } from '../logic';
import type * as Web from './ShortcutsCard';
import { pickShortcuts } from './shortcutsPick';
import { Box, Text, widestCells } from '@term/prim';

export { pickShortcuts } from './shortcutsPick';

export const ShortcutsCard: typeof Web.ShortcutsCard = ({ title }) => {
  const t = useStrings(strings);
  const rows = pickShortcuts(useShortcuts());
  // The keys take the widest key's column ("Ctrl+K", "g c"), so every label starts on one column.
  const keysOf = (r: { keys: readonly string[] }) => r.keys.flatMap((combo) => combo.split(' '));
  const keyCells = (keys: string[]) => keys.reduce((n, k) => n + widestCells([k]), 0) + Math.max(0, keys.length - 1);
  const keyWidth = Math.max(keyCells([CUSTOMIZE_KEY]), ...rows.map((r) => keyCells(keysOf(r))));
  const line = (key: string, keys: string[], label: string) => (
    <Box key={key} dir="row" gap={2} shrink={0}>
      <Box dir="row" gap={1} shrink={0} width={keyWidth}>{keys.map((k, i) => <Text key={`${i}-${k}`} bold>{k}</Text>)}</Box>
      <Text>{label}</Text>
    </Box>
  );
  return (
    <Widget size="s" level="fill" title={title} actions={<TextButton onPress={() => openShortcutsSheet()}>{t('keys.all')}</TextButton>}>
      <Box dir="column" shrink={0}>
        {rows.map((r) => line(r.keys.join(' '), keysOf(r), r.label))}
        {line('customize', [CUSTOMIZE_KEY], t('customize.key'))}
      </Box>
    </Widget>
  );
};

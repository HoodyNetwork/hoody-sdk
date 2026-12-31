// ThingMark in the terminal. Words in a wrapped paragraph take no press here, so a reply lists the things it names under it (ThingsBelow,
// Reply.term.tsx), each a button that opens the Hub's page; a file stands in the list of paths where its whole path is named. ThingRows:
// the notes an answer's own work changed, with what was added.
import { useState } from 'react';
import type * as Web from './ThingMark';
import { hostEnv } from '@core';
import { Box, Text } from '@term/prim';
import { Button } from '../../controls/Button';
import { TextButton } from '../../controls/Link';
import { ActionMenu, type MenuAction } from '../../overlays/Overlays';
import { useStrings } from '../../strings';
import { useLinkHost } from '../linkHost';
import { clean, scrubSecrets } from '../code';
import type { Thing, Touched } from './things.pure';
import { opens, openThing } from './Things';
import strings from './things.strings.en.json';

export const addressOf: typeof Web.addressOf = (x) => `${hostEnv().pageAddress?.origin ?? ''}/auth/home#${x.page}`;

export const ThingMark: typeof Web.ThingMark = ({ thing: x, children }) => {
  const t = useStrings(strings);
  const host = useLinkHost();
  if (!opens(x, host)) return <>{children}</>;
  return <TextButton literal aria-label={t('thing.open', { name: x.name })} onPress={() => openThing(x, host)}>{x.name}</TextButton>;
};

/** The things a finished reply names, each a button, on a line of their own under it. */
export function ThingsBelow({ things }: { things: readonly Thing[] }) {
  const t = useStrings(strings);
  const host = useLinkHost();
  const shown = things.filter((x) => opens(x, host));
  if (shown.length === 0) return null;
  return (
    <Box dir="row" gapX={2} wrap shrink={0}>
      <Text colour="muted">{t('thing.below')}</Text>
      {shown.map((x) => <ThingMark key={x.key} thing={x}>{x.name}</ThingMark>)}
    </Box>
  );
}

function ThingRow({ thing: x, lines }: Touched) {
  const t = useStrings(strings);
  const host = useLinkHost();
  const [shown, setShown] = useState(false);
  const added = `+${lines.length}`, said = shown ? lines.map((y) => `  + ${clean(scrubSecrets(y), 300).text}`) : [];
  if (!opens(x, host)) return null;
  const items: MenuAction[] = [{ id: 'copy', label: t('thing.copy'), icon: 'link', copy: addressOf(x), onAction: () => undefined }];
  return (
    <Box dir="column" shrink={0}>
      <Box dir="row" gapX={1} wrap shrink={0} sem={{ role: 'group', name: x.name }}>
        <Text colour="muted">{x.name}</Text>
        {lines.length > 0 ? <Text colour="ok">{added}</Text> : null}
        {lines.length > 0 ? <TextButton aria-expanded={shown} onPress={() => setShown(!shown)}>{t(shown ? 'thing.what.hide' : 'thing.what.show')}</TextButton> : null}
        <Button size="sm" variant="secondary" aria-label={t('thing.open', { name: x.name })} onPress={() => openThing(x, host)}>{t('thing.openWord')}</Button>
        <ActionMenu items={items} label={t('thing.more', { name: x.name })} size="sm" />
      </Box>
      {said.map((y, i) => <Text key={i} colour="muted">{y}</Text>)}
    </Box>
  );
}

/** A terminal keeps no room: it draws its lines anew. */
export const ThingRoom: typeof Web.ThingRoom = () => <></>;

export const ThingRows: typeof Web.ThingRows = ({ touched }) => <>{touched.map((x) => <ThingRow key={x.thing.key} {...x} />)}</>;

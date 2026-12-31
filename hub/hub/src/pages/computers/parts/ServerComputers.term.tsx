// The computers on one server in the terminal: on one wrapping line, three cells apart, each its colour, its link and its
// state in words, as in every computer row. A line a computer pushed the server's facts off a 24-row screen once it held
// a dozen.
import { Button, ComputerLetter, ComputerStatePill, Link, useStrings } from '@kit';
import { Box, Text } from '@term/prim';
import strings from '../strings.en.json';
import { links } from '../links';
import { computerRowOf } from './computerRow';
import { AnotherServer } from './inside/all/ServerPlate';
import own from './inside/all/strings.en.json';
import type * as Web from './ServerComputers';

export const ServerComputers: typeof Web.ServerComputers = ({ computers }) => {
  const t = useStrings(strings);
  return (
    <Box dir="row" wrap gapX={3} shrink={0} sem={{ role: 'list' }}>
      {computers.map(computerRowOf).map((c) => (
        <Box key={c.id} dir="row" gap={1} shrink={0} sem={{ role: 'listitem' }}>
          <Box shrink={0}><ComputerLetter name={c.name} color={c.color} /></Box>
          <Link variant="nav" href={c.href}>{`${c.name} ${t('nav.more')}`}</Link>
          <ComputerStatePill state={c.state} id={c.id} />
        </Box>
      ))}
    </Box>
  );
};

/** Under the list: how much room is left, and a computer made right there. */
export const RoomHere: typeof Web.RoomHere = ({ cap, server, onNew }) => {
  const t = useStrings(own);
  const left = cap && Math.max(0, cap.max - cap.used);
  return (
    <Box dir="row" gap={2} shrink={0}>
      <Text colour="muted">{!cap ? t('free.whole') : left ? t('free.left', { count: left }) : t('full.of', { used: cap.used, max: cap.max })}</Text>
      {left === 0 ? <AnotherServer from={links.servers} button /> : onNew ? <Button size="sm" variant="secondary" aria-label={t('free.newOn', { server })} onPress={onNew}>{t('free.new')}</Button> : null}
    </Box>
  );
};

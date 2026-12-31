// PathMark in the terminal: the path as a button that opens the one menu of a path (kit/path/pathMenu.ts), with the web's check on the
// chat's computer. Words in a wrapped paragraph take no press here, so a reply lists its paths under it (PathsBelow, Reply.term.tsx).
import { useMemo } from 'react';
import type * as Web from './PathMark';
import { Box, Text } from '@term/prim';
import { TextButton } from '../controls/Link';
import { useGo } from '../nav';
import { ActionMenu } from '../overlays/Overlays';
import { useStrings } from '../strings';
import pathStrings from '../path/path.strings.en.json';
import { ChatLinkHost } from './linkHost';
import { PathProbe, usePathMenu } from './pathActions';

export { pressable } from './pathActions';
export type { PathMarkProps } from './PathMark';

export const PathMark: typeof Web.PathMark = ({ target, exact, children, dots }) => {
  const m = usePathMenu(target, exact);
  return (
    <>
      {m.probe ? <PathProbe key={m.probe.at} {...m.probe} /> : null}
      <ActionMenu items={m.items} label={m.label} {...(dots ? {} : { trigger: <TextButton literal aria-label={target}>{typeof children === 'string' ? children : target}</TextButton>, placement: 'bottom start' as const })} isOpen={m.open} onOpenChange={m.setOpen} />
    </>
  );
};

export const PathOn: typeof Web.PathOn = ({ computer, realm, boardAdd, ...path }) => {
  const go = useGo();
  const id = computer?.id, project = computer?.project, name = computer?.name, server = computer?.server;
  const chat = useMemo(() => (id && project ? { id, project, name: name ?? '', ...(server ? { server } : {}) } : null), [id, project, name, server]);
  return <ChatLinkHost value={{ chat, realm, openHub: go, boardAdd }}><PathMark {...path} /></ChatLinkHost>;
};

/** The paths a finished reply names, each with its menu, on lines of their own under it. */
export function PathsBelow({ paths }: { paths: ReadonlySet<string> }) {
  const t = useStrings(pathStrings);
  return (
    <Box dir="row" gapX={2} wrap shrink={0}>
      <Text colour="muted">{t('paths')}</Text>
      {[...paths].map((p) => <PathMark key={p} target={p} />)}
    </Box>
  );
}

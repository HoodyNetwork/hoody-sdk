// One tile for an empty Board: the six used most and a page of the Hub, as buttons. The computer's apps have a line of their
// own (AppsLine); everything else (notes, code, SQLite, a web address, SSH) is in "Add a tile", at the end of this line.
import { computerState } from '@core';
import { Button, SignText, useContributions, useConversationList, type PixelSignName } from '@kit';
import type { BoardComputer } from '../computers';
import { CATALOG, oneSession, startView } from '../embed/catalog';
import type { Tile } from '../model/boards';
import type { PickerProps } from './Picker';
import { programSigns } from './programSigns';
import { useT } from './text';

interface Choice {
  id: string;
  name: string;
  sign: PixelSignName;
  onPress: () => void;
}

export type FirstStep = NonNullable<PickerProps['start']>;

export function FirstTile({ computer, open, pick, terminal }: {
  /** Opens a new terminal at once; without it the terminal's own step asks which. */
  terminal?: (() => void) | undefined;
  computer: BoardComputer;
  open: (start: FirstStep) => void;
  pick: (tile: Tile) => void;
}) {
  const t = useT();
  const chats = useConversationList(null, null);
  const bots = useContributions().tileViews.some((v) => v.pageId === 'bots' && v.id === 'bot');
  const id = computer.id;
  const running = computerState(computer.status) === 'running';
  const choices: Choice[] = [];
  for (const program of ['browser', 'terminal', 'display', 'files'] as const) {
    const view = startView(CATALOG, program);
    if (view === undefined) continue;
    choices.push({
      id: program, name: t('program.' + program), sign: programSigns[program],
      onPress: () => {
        if (program === 'terminal' && terminal) terminal();
        else if (oneSession(CATALOG, program)) pick({ project: computer.project_id, computer: id, program, session: 1, view });
        else open({ step: 'session', computer: id, program });
      },
    });
  }
  if (running && bots) choices.splice(2, 0, {
    id: 'bots', name: t('browse.tab.bots'), sign: 'bot',
    onPress: () => open({ step: 'program', computer: id, tab: 'bots' }),
  });
  if (running && chats.available) choices.splice(3, 0, {
    id: 'agent', name: t('program.agent'), sign: 'chat',
    onPress: () => open({ step: 'conv', computer: id }),
  });
  choices.push({ id: 'page', name: t('start.page'), sign: 'hub', onPress: () => open({ step: 'program', computer: id, tab: 'pages' }) });
  return <>{choices.map((x) => <Button key={x.id} chip={false} onPress={x.onPress}><SignText sign={{ pixel: x.sign }}>{x.name}</SignText></Button>)}</>;
}

// The opened browser has the whole width in a terminal: the chat of the agent that works in it is one button away, on its own page.
// GoOn stays: it tells that agent it has the browser back after "Hand back", and draws nothing.
import { Button, useGo, useStrings } from '@kit';
import { Box } from '@term/prim';
import { chatLink } from '../../ai/links';
import type * as Web from './Beside';
import { GoOn } from './Control';
import strings from './strings.en.json';
import { useWorkers } from './workers';

export const Beside: typeof Web.Beside = ({ at, children }) => {
  const t = useStrings(strings);
  const go = useGo();
  const worker = useWorkers().of(at ?? NOWHERE);
  const chat = at?.available && worker ? chatLink({ sid: worker.sid, computer: worker.computer, realm: worker.realm, id: worker.id }) : '';
  return (
    <Box dir="column" gap={1} shrink={0}>
      {children}
      {at?.available && worker && <GoOn at={at} worker={worker} />}
      {chat && worker && <Box dir="row" shrink={0}><Button size="sm" onPress={() => go(chat)}>{t('toChat', { name: worker.name })}</Button></Box>}
    </Box>
  );
};

/** No browser: no chat is kept for it. */
const NOWHERE = { computer: { id: '', name: '', project_id: '', server_name: '', status: '' }, index: 0 };

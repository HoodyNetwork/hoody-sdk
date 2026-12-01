// The zero state's parts in the terminal. The web's place (a 560px column centred, room above and below) left spacer
// rows at 80x24 and a block floating in a wide pane: here the state starts at the content's edge and top. The first
// setup read says what it does in words (a two-row skeleton drew nothing to read). The invite card is the state's
// own field and Redeem, set in as the state's body is (its border is not drawn here). A terminal hears no return to
// the page, so a state that ends away from it (on the list, the free-server check) offers Check again, which only
// reads the setup again (never a claim). The free-server check runs in a web browser: it is a hand-off (the address,
// Copy link, Open), and Home, which in a terminal only hands it off too, is not offered for it.
import { Box, Text } from '@term/prim';
import { Button, Handoff, useStrings } from '@kit';
import type * as Web from './ZeroBits';
import { ZERO_STARTABLE } from '../data';
import { links as home } from '../../home/links';
import strings from '../strings.en.json';

export const ZeroWrap: typeof Web.ZeroWrap = ({ children }) => <Box dir="column" shrink={0}>{children}</Box>;

export const ZeroLoading: typeof Web.ZeroLoading = () => {
  const t = useStrings(strings);
  return <Box shrink={0} sem={{ role: 'status' }}><Text colour="muted">{t('zero.loading')}</Text></Box>;
};

/** The cells the kit's state block sets its body and actions in from its edge (StateBlock STATE_INSET): the field and
 *  Redeem stand under the title's first letter, as the body above them does. */
const STATE_BODY_INSET = 2;

export const InviteCard: typeof Web.InviteCard = ({ children }) => <Box dir="column" shrink={0} pad={{ left: STATE_BODY_INSET }}>{children}</Box>;

export const Reread: typeof Web.Reread = ({ onPress, busy }) => {
  const t = useStrings(strings);
  return <Button variant="secondary" icon="reload" busy={busy} onPress={onPress}>{t('zero.retry')}</Button>;
};

export const HomeWay: typeof Web.HomeWay = ({ kind, primary, onHome }) => {
  const t = useStrings(strings);
  if (!onHome || ZERO_STARTABLE.includes(kind)) return null;
  return <Button variant={primary ? 'primary' : 'secondary'} onPress={onHome}>{t('zero.home')}</Button>;
};

export const CheckHandoff: typeof Web.CheckHandoff = ({ kind }) => {
  const t = useStrings(strings);
  if (!ZERO_STARTABLE.includes(kind)) return null;
  return <Handoff reason={t('zero.check.handoffReason')} what={t('zero.check.handoffWhat')} to={home.setup} />;
};

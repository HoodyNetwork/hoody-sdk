import { Box, Text } from '@term/prim';
import { CopyButton } from '../data/Ids';
import { Row } from '../layouts/Stack';
import { maskSignIn } from '../states/handoff.pure';
import { useStrings } from '../strings';
import { LinkButton } from './Button';
import type * as Web from './OutLink';
import { shortAddress } from './OutLink.pure';
import strings from './OutLink.strings.en.json';

export type { OutLinkProps } from './OutLink';

/** Keep the destination below the actions so a long path can wrap across the full width. */
export const OutLink: typeof Web.OutLink = ({ url, children, variant = 'primary', size = 'md', more, gives, onTaken }) => {
  const t = useStrings(strings);
  const address = shortAddress(url) || gives;
  // No browser and no clipboard here (over SSH): an address without a sign-in value is shown, so it can still be opened.
  const open = maskSignIn(url) === url ? { secret: false } : {};
  return (
    <Box dir="column" shrink={0}>
      <Row wrap>
        <LinkButton href={url} {...open} variant={variant} size={size} wrap onPress={() => onTaken?.()}>{children}</LinkButton>
        <CopyButton getValue={() => { onTaken?.(); return url; }} exact label={t('copy')} withLabel size={size} />
        {more}
      </Row>
      {address && <Text colour="muted" shrink={0}>{address}</Text>}
    </Box>
  );
};

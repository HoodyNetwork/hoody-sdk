import type * as Web from './WindowHeading';
import { Box, Text } from '../../term/prim';
import { PixelSign } from '../PixelSign';

export type { WindowHeadingProps, WindowSceneName } from './WindowHeading';

export const WindowTitle: typeof Web.WindowTitle = ({ sign, title, mark }) => (
  <>
    {sign && <PixelSign name={sign} />}
    {mark != null && <Box dir="row" shrink={0}>{mark}</Box>}
    <Text bold grow={1}>{title}</Text>
  </>
);

// It never shrinks: in a window as tall as the screen it lost its last line, and only the body scrolls.
export const WindowDescription: typeof Web.WindowDescription = ({ why, children }) => (
  <>
    {typeof why === 'string' ? <Text colour="muted" shrink={0}>{why}</Text> : why}
    {children}
  </>
);

export const Scene: typeof Web.Scene = () => <></>;

export const SafetyNote: typeof Web.SafetyNote = ({ children }) =>
  typeof children === 'string' ? <Text colour="muted" shrink={0}>{children}</Text> : <>{children}</>;

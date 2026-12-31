import { Box, Scroll, cols, rows, useBoxSize } from '../../term/prim';
import type * as Web from './WithSide';

export type { WithSideProps } from './WithSide';

export const WithSide: typeof Web.WithSide = ({ children, side, sideLabel, sideFill }) => {
  const [size, onSize] = useBoxSize();
  const beside = side != null && (size?.width ?? 0) >= 125;
  const fill = { grow: 1, basis: 0, minHeight: 0 };
  return (
    <Box dir={beside ? 'row' : 'column'} gap={beside ? cols(6) : rows(6)} onSize={onSize} {...(sideFill ? fill : { shrink: 0 })}>
      <Box dir="column" minWidth={0} {...(beside || sideFill ? fill : { shrink: 0 })}>
        {sideFill ? <Scroll grow={1} followFocus>{children}</Scroll> : children}
      </Box>
      {side != null && (
        <Box
          dir="column"
          border
          borderColour="line"
          padX={cols(5)}
          padY={rows(5)}
          sem={{ role: 'complementary', name: sideLabel }}
          {...(beside ? { width: 40, shrink: 0 } : sideFill ? fill : { shrink: 0 })}
          alignSelf={beside && !sideFill ? 'start' : 'stretch'}
        >
          {sideFill ? <Scroll grow={1} followFocus>{side}</Scroll> : side}
        </Box>
      )}
    </Box>
  );
};

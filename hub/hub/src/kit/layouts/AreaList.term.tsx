import { createContext } from 'react';
import { Box, Text } from '../../term/prim';
import type * as Web from './AreaList';

export type { AreaListProps } from './AreaList';
export const AreaSlot: typeof Web.AreaSlot = createContext<HTMLElement | null | undefined>(undefined);
export const AreaHere: typeof Web.AreaHere = createContext<((tail: string | null) => void) | null>(null);

export const AreaList: typeof Web.AreaList = ({ title, actions, search, children }) => (
  <Box dir="column">
    <Text bold>{title}</Text>
    {actions}
    {search}
    {children}
  </Box>
);

// In the browser a computer's ports and short addresses stand in its own place, Programs & addresses on Computers, so
// ?tab=ports leads there. A terminal keeps the tab (parts/PortsTab.tsx).
import { hostEnv } from '@core';

export const portsMoved = (): boolean => hostEnv().browserPage === true;

// For tests: a tile drawn by itself, with core's query client around it as the page has it (the box of a new conversation reads
// the account's models and files through it).
import { CoreQueryProvider } from '@core';
import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';

export const renderTile = (tile: ReactElement): RenderResult => render(tile, { wrapper: CoreQueryProvider });

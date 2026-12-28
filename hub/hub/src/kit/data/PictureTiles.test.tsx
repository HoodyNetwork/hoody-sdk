// PictureTiles: a list named by its label, and a name that is a press breaks inside its tile (a text button by itself does not).
// drawn: the rule only holds if the tile draws the button right inside its name, which only the drawn tile shows
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { boot } from '@core/test/env';
import { TextButton } from '../controls/Link';
import { PictureTile, PictureTiles } from './PictureTiles';

const css = readFileSync(join(__dirname, 'PictureTiles.module.css'), 'utf8');

beforeEach(() => {
  boot();
});

it('a long name that is a press may break: the rule finds the button the tile draws', () => {
  render(<PictureTiles label="Files"><PictureTile icon="file" picture={null} name={<TextButton literal>{'a'.repeat(60)}</TextButton>} /></PictureTiles>);
  const button = within(screen.getByRole('list', { name: 'Files' })).getByRole('button');
  expect(button.matches('span > [data-text-button]')).toBe(true);
  expect(/\.name > \[data-text-button\] \{([^}]*)\}/.exec(css)?.[1]).toContain('white-space: normal;');
  expect(/\.name \{([^}]*)\}/.exec(css)?.[1]).toContain('overflow-wrap: anywhere;');
});

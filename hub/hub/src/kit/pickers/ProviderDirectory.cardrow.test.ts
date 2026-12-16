// The name wraps within its grid cell while the setup action keeps a separate column.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

it('provider name and setup action share the card grid', () => {
  const css = readFileSync(path.join(__dirname, 'ModelChooser.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  expect(/\.cardTop\s*\{([^}]*)\}/.exec(css)?.[1]).toMatch(/display:\s*contents;/);
  expect(/\.cardName\s*\{([^}]*)\}/.exec(css)?.[1]).toMatch(/overflow-wrap:\s*anywhere;/);
  expect(/\.cardSetup\s*\{([^}]*)\}/.exec(css)?.[1]).toMatch(/grid-column:\s*3;/);
});

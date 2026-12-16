// Keys on a phone (float rule 3): the API keys tab uses kit ListDetailPage directly, with no page-local
// .frameFill height: 100% wrapper that could clip phone scroll room behind the bottom bar or FAB.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = fs.readFileSync(path.join(__dirname, 'parts/keys.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const keysTab = fs.readFileSync(path.join(__dirname, 'parts/KeysTab.tsx'), 'utf8');

describe('keys: phone scroll height is owned by kit ListDetailPage', () => {
  it('has no page-local .frameFill height trap in keys.module.css and delegates layout to ListDetailPage', () => {
    expect(css).not.toMatch(/\.frameFill\b/);
    expect(keysTab).toMatch(/<ListDetailPage\b/);
  });
});

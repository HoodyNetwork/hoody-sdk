// MarkdownViewer's Download name: through the real core save, a name past the save cap keeps the caller's extension. The end
// of a long name the caller does not control (a listing's id) never becomes the saved file's type.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MarkdownViewer } from './MarkdownViewer';
import { VIEWER_NAME_MAX, viewerSaveName } from './MarkdownViewer.pure';

const names: string[] = [];
beforeEach(() => {
  names.length = 0;
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:t/1', revokeObjectURL: () => undefined }));
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download); });
});
afterEach(() => { vi.restoreAllMocks(); });

describe('viewerSaveName', () => {
  it('a name within the cap is kept as written', () => {
    expect(viewerSaveName('changelog-body.md')).toBe('changelog-body.md');
    expect(viewerSaveName('a'.repeat(VIEWER_NAME_MAX))).toBe('a'.repeat(VIEWER_NAME_MAX));
  });
  it('a longer name is cut from its stem and keeps its extension', () => {
    const cut = viewerSaveName('a'.repeat(115) + '.html-body.md');
    expect(cut).toHaveLength(VIEWER_NAME_MAX);
    expect(cut.endsWith('.md')).toBe(true);
    expect(cut.endsWith('.html')).toBe(false);
  });
  it('no extension, or one too long to be one: cut at the end', () => {
    expect(viewerSaveName('a'.repeat(200))).toBe('a'.repeat(VIEWER_NAME_MAX));
    expect(viewerSaveName('a.' + 'b'.repeat(200))).toHaveLength(VIEWER_NAME_MAX);
  });
});

describe('MarkdownViewer Download name', () => {
  it('a 115-character name then .html-body.md is saved as .md, and the button names that file', async () => {
    const long = 'a'.repeat(115) + '.html-body.md';
    render(<MarkdownViewer label="Markdown body" source={'<script>alert(1)</script>\n'} fileName={long} />);
    await userEvent.click(screen.getByRole('button', { name: /download/i }));
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/\.md$/);
    expect(names[0]).not.toMatch(/\.html$/);
    expect(screen.getByRole('button', { name: new RegExp(`${(names[0] ?? '').replace(/\./g, '\\.')}`) })).toBeInTheDocument();
  });
});

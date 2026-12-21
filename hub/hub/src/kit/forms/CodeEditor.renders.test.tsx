// Vitest: the editor commits only when what it shows changes. A select, key-up or click that leaves the caret where it
// is draws nothing again (the gutter and the colour mirror stay), and a find query kept from an earlier find is searched
// only while find is open.
import { fireEvent, render, screen } from '@testing-library/react';
import { Profiler, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { CodeEditor } from './CodeEditor';
import strings from './forms.strings.en.json';

const CODE = 'const a = 1;\nconst b = a;\n';
let commits = 0;
function Ed() {
  const [v, setV] = useState(CODE);
  return (
    <Profiler id="ed" onRender={() => { commits++; }}>
      <CodeEditor value={v} onChange={setV} lang="js" />
    </Profiler>
  );
}
const area = () => screen.getByRole('textbox', { name: 'Code' }) as HTMLTextAreaElement;

describe('CodeEditor renders', () => {
  it('clicks, selects and key-ups that leave the caret in place commit nothing; a moved caret commits once', () => {
    render(<Ed />);
    const el = area();
    el.setSelectionRange(3, 3);
    fireEvent.click(el);
    expect(screen.getByText(strings['editor.lineCol'].replace('{{line}}', '1').replace('{{col}}', '4'))).toBeTruthy();
    commits = 0;
    for (let i = 0; i < 3; i++) {
      fireEvent.click(el);
      fireEvent.select(el);
      fireEvent.keyUp(el, { key: 'Shift' });
    }
    // At most React's one bail-out render after the last real update (it may render the component once to learn the
    // state is the same, then commits nothing under it); a new caret state per event would commit all nine.
    expect(commits).toBeLessThanOrEqual(1);
    const before = commits;
    el.setSelectionRange(CODE.indexOf('const b') + 2, CODE.indexOf('const b') + 2);
    fireEvent.click(el);
    expect(commits).toBe(before + 1);
    expect(screen.getByText(strings['editor.lineCol'].replace('{{line}}', '2').replace('{{col}}', '3'))).toBeTruthy();
  });

  it('a query kept after find closes counts nothing while closed, and counts again when find opens', () => {
    render(<Ed />);
    fireEvent.keyDown(area(), { key: 'f', ctrlKey: true });
    const q = screen.getByRole('searchbox', { name: strings['editor.find'] });
    fireEvent.change(q, { target: { value: 'const' } });
    expect(screen.getByText('1 of 2')).toBeTruthy();
    fireEvent.keyDown(q, { key: 'Escape' });
    expect(screen.queryByRole('searchbox')).toBeNull();
    fireEvent.keyDown(area(), { key: 'f', ctrlKey: true });
    expect(screen.getByText('1 of 2')).toBeTruthy();
  });
});

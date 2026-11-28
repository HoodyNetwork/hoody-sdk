// CodeEditor's find handle counts with the find bar's case rule: with Match case on, `find("a")` returns
// the count the bar shows, not a case-insensitive one.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createRef, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { CodeEditor, type CodeEditorHandle } from './CodeEditor';
import strings from './forms.strings.en.json';

const CODE = 'a A a\nA\n';
const handle = createRef<CodeEditorHandle>();
function Ed() {
  const [v, setV] = useState(CODE);
  return <CodeEditor ref={handle} value={v} onChange={setV} />;
}

describe('CodeEditor find handle', () => {
  it('counts as the bar does, with and without Match case', async () => {
    render(<Ed />);
    let n = 0;
    await act(async () => { n = handle.current!.find('a'); });
    expect(n).toBe(4);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: strings['editor.matchCase'] }));
    });
    expect(screen.getByText('1 of 2')).toBeTruthy();
    await act(async () => { n = handle.current!.find('a'); });
    expect(n).toBe(2);
  });
});

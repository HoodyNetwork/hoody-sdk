// The Code tab on the page (fixtures): the assistant, folded to a line at the foot of the code, opens on the script
// shown; the editor's toolbar holds Copy code and Download.
import { renderPage, screen, userEvent } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

describe('the Code tab on the page', () => {
  it('the line at the foot of the code opens the assistant, with its box to write in', async () => {
    await renderPage(page, { path: '/scripts?sel=atlas.00a1~weather.ts&tab=code' });
    expect(await screen.findByRole('button', { name: strings['code.copy'] }, { timeout: 20000 })).toBeTruthy();
    expect(screen.getByRole('button', { name: strings['code.download'] })).toBeTruthy();
    // Folded there is no box yet, only the line (parts/Bench.tsx AssistantLine), in the words of the box it opens.
    expect(screen.queryByRole('textbox', { name: strings['ai.ask'] })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['ai.ask'] }));
    expect(await screen.findByRole('textbox', { name: strings['ai.ask'] }, { timeout: 5000 })).toBeTruthy();
  }, 60000);
});

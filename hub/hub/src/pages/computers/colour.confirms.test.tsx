// Stop, Restart and Delete name the computer in a title beside the window's own sign (a dot of its colour stands there in the
// terminal only); the dialog's accessible name stays the plain title string. Run's danger confirm has a line with the mark and the name.
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { queryClient } from '@core';
import { interpolate } from '@kit';
import { boot } from '@core/test/env';
// eslint-disable-next-line no-restricted-imports -- a test harness for the part, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { renderPage } from '@app/testing';
import { DeleteComputer, StopConfirm } from './parts/Dialogs';
import { computers } from './fixtures';
import page from './page';
import strings from './strings.en.json';


const atlas = computers.find((c) => c.name === 'atlas')!;
const heading = () => document.querySelector('[slot="title"]') as HTMLElement;

describe('computers: confirms name the computer in their title', () => {
  it.each([
    ['stop', 'Stop atlas?'],
    ['restart', 'Restart atlas?'],
  ] as const)('%s: accessible name is the plain title; the window has its sign, and no dot of colour beside it', (op, title) => {
    boot();
    expect(strings[`confirm.${op}.title`]).toBe(title.replace('atlas', '{{name}}'));
    render(<StopConfirm c={atlas} op={op} onClose={() => undefined} onConfirm={() => undefined} />);
    expect(screen.getByRole('alertdialog', { name: title })).toBeInTheDocument();
    if (op === 'stop') expect(screen.getByRole('alertdialog')).toHaveTextContent(interpolate(strings['confirm.stop.body'], { name: atlas.name }));
    expect(heading().querySelector('[data-computer-color]')).toBeNull();
    expect(heading().textContent).toBe(title);
  });

  it('delete: the same, on the typed confirm', () => {
    boot();
    render(<QueryClientProvider client={queryClient}><DeleteComputer c={atlas} onClose={() => undefined} onDone={() => undefined} /></QueryClientProvider>);
    expect(screen.getByRole('alertdialog', { name: 'Delete atlas?' })).toBeInTheDocument();
    expect(heading().querySelector('[data-computer-color]')).toBeNull();
    expect(heading().textContent).toBe('Delete atlas?');
  });

  it('a computer without a valid colour: the title shows no mark and still reads the same', () => {
    boot();
    render(<StopConfirm c={{ ...atlas, color: 'red;x:url()' }} op="stop" onClose={() => undefined} onConfirm={() => undefined} />);
    expect(screen.getByRole('alertdialog', { name: 'Stop atlas?' })).toBeInTheDocument();
    expect(heading().querySelector('[data-computer-color]')).toBeNull();
    expect(document.body.innerHTML).not.toContain('url()');
  });
});

describe('computers: Run’s danger confirm names the computer with its mark', () => {
  it('shows its mark and name above the body for a destructive command', async () => {
    const user = userEvent.setup();
    const target = computers.find((c) => c.name === 'borealis')!;
    await renderPage(page, { path: `/computers?sel=borealis.${target.id.slice(-4)}&tab=run` });
    const box = await screen.findByRole('textbox', { name: strings['run.label'] }, { timeout: 8000 });
    await user.type(box, 'rm -rf /tmp/x');
    fireEvent.click(screen.getByRole('button', { name: strings['run.go'] }));
    const dialog = await screen.findByRole('alertdialog', { name: strings['run.confirm.title'] });
    const line = within(dialog).getByText('borealis').closest('div') as HTMLElement;
    expect(line.textContent).toBe('borealis');
    expect(line.querySelector('[data-computer-color]')).toHaveAttribute('data-computer-color', target.color?.toUpperCase());
    expect(within(dialog).getByText(/can delete data on borealis/)).toBeInTheDocument();
  });
});

// FormFooter `explain`: an untouched form says "No changes yet." in the state slot, and its off submit carries the
// line as its reason (focusable, described); without `explain` the footer looks as it always did. Any line the page
// gives, and any outcome, still wins the slot.
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { boot } from '@core/test/env';
import { Form, FormFooter } from './more';
import ms from './more.module.css';

beforeEach(() => boot());

const NO = 'No changes yet.';

describe('FormFooter explain', () => {
  it('says why an untouched form cannot be saved, and the submit carries it', () => {
    render(
      <Form onSubmit={() => undefined}>
        <FormFooter dirty={false} explain onSubmit={() => undefined} submitLabel="Save" />
      </Form>,
    );
    expect(screen.getByText(NO, { ignore: '[hidden]' })).toBeVisible();
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(save).toHaveAccessibleDescription(NO);
  });

  it('without explain nothing changes: no line, a plain disabled submit', () => {
    render(
      <Form onSubmit={() => undefined}>
        <FormFooter dirty={false} onSubmit={() => undefined} submitLabel="Save" />
      </Form>,
    );
    expect(screen.queryByText(NO)).toBeNull();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('once edited the line goes ("Unsaved changes" as before) and the submit is on', () => {
    render(
      <Form onSubmit={() => undefined}>
        <FormFooter dirty explain onSubmit={() => undefined} submitLabel="Save" />
      </Form>,
    );
    expect(screen.queryByText(NO)).toBeNull();
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('a page\'s string reason is the line and the off submit\'s reason', () => {
    const why = 'Enter a port and a description.';
    render(
      <Form onSubmit={() => undefined}>
        <FormFooter dirty requireDirty={false} submitDisabled explain reason={why} onSubmit={() => undefined} submitLabel="Add rule" />
      </Form>,
    );
    expect(screen.getByText(why, { ignore: '[hidden]' })).toBeVisible();
    expect(screen.queryByText(NO)).toBeNull();
    expect(screen.getByRole('button', { name: 'Add rule' })).toHaveAccessibleDescription(why);
  });

  it('a create form (requireDirty off) has nothing to explain while it can send', () => {
    render(
      <Form onSubmit={() => undefined}>
        <FormFooter dirty={false} requireDirty={false} explain onSubmit={() => undefined} submitLabel="Create" />
      </Form>,
    );
    expect(screen.queryByText(NO)).toBeNull();
    expect(screen.getByRole('button', { name: 'Create' })).toBeEnabled();
  });
});


describe('FormFooter explain: what it never says', () => {
  it('a locked form (read-only, held) never says "No changes yet.", on the line or on the button', () => {
    render(
      <Form onSubmit={() => undefined} locked>
        <FormFooter dirty={false} explain onSubmit={() => undefined} submitLabel="Save" />
      </Form>,
    );
    expect(screen.queryByText(NO)).toBeNull();
    expect(screen.getByRole('button', { name: 'Save' })).not.toHaveAccessibleDescription(NO);
  });

  it('a formatted reason is the line, and the button is never described as "No changes yet."', () => {
    render(
      <Form onSubmit={() => undefined}>
        <FormFooter dirty={false} explain reason={<span>Enter a port.</span>} onSubmit={() => undefined} submitLabel="Save" />
      </Form>,
    );
    expect(screen.getByText('Enter a port.', { ignore: '[hidden]' })).toBeInTheDocument();
    expect(screen.queryByText(NO)).toBeNull();
    expect(screen.getByRole('button', { name: 'Save' })).not.toHaveAccessibleDescription(NO);
  });
});

describe('FormFooter explain with a formatted reason', () => {
  it('a formatted reason on an off submit: the button stays focusable and is described by the reason\'s words', () => {
    render(
      <Form onSubmit={() => undefined}>
        <FormFooter dirty requireDirty={false} submitDisabled explain reason={<span>Enter a <strong>port</strong>.</span>} onSubmit={() => undefined} submitLabel="Add rule" />
      </Form>,
    );
    const add = screen.getByRole('button', { name: 'Add rule' });
    expect(add).not.toBeDisabled();
    expect(add).toHaveAttribute('aria-disabled', 'true');
    expect(add).toHaveAccessibleDescription('Enter a port.');
  });

  it('without explain a formatted reason changes nothing: a plain disabled submit', () => {
    render(
      <Form onSubmit={() => undefined}>
        <FormFooter dirty requireDirty={false} submitDisabled reason={<span>Enter a port.</span>} onSubmit={() => undefined} submitLabel="Add rule" />
      </Form>,
    );
    expect(screen.getByRole('button', { name: 'Add rule' })).toBeDisabled();
  });
});

describe('FormFooter state row while it sends', () => {
  const state = (c: HTMLElement) => c.querySelector(`.${ms.footerState}`) as HTMLElement;

  it('keeps the row it had ("Unsaved changes") while busy, so the footer does not lose a row', () => {
    const { container, rerender } = render(<FormFooter dirty onSubmit={() => undefined} submitLabel="Save" />);
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    expect(state(container)).not.toHaveAttribute('data-keep');
    rerender(<FormFooter dirty busy onSubmit={() => undefined} submitLabel="Save" />);
    expect(state(container)).toBeEmptyDOMElement();
    expect(state(container)).toHaveAttribute('data-keep');
    rerender(<FormFooter dirty={false} onSubmit={() => undefined} submitLabel="Save" />);
    expect(state(container)).not.toHaveAttribute('data-keep');
  });

  it('adds no row while busy when it had none', () => {
    const { container, rerender } = render(<FormFooter dirty={false} requireDirty={false} onSubmit={() => undefined} submitLabel="Create" />);
    expect(state(container)).toBeEmptyDOMElement();
    rerender(<FormFooter dirty={false} requireDirty={false} busy onSubmit={() => undefined} submitLabel="Create" />);
    expect(state(container)).not.toHaveAttribute('data-keep');
  });

  it('the empty state slot is hidden unless it is kept', () => {
    const css = readFileSync(path.join(import.meta.dirname, 'more.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toMatch(/\.footerState:empty:not\(\[data-keep\]\)\s*\{\s*display:\s*none/);
    expect(css).not.toMatch(/\.footerState:empty\s*\{/);
  });
});

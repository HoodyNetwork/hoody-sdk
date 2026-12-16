import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CountryFlag } from './CountryFlag';

describe('CountryFlag', () => {
  it('draws the flag with its upper-case code as the name, in any case', () => {
    const { getByRole } = render(<CountryFlag code="sg" />);
    const el = getByRole('img', { name: 'SG' });
    expect(el.textContent).toBe('🇸🇬');
    expect(el).toHaveAttribute('aria-label', 'SG');
    expect(el).toHaveAttribute('title', 'SG');
  });

  it('a label replaces the name', () => {
    const { getByRole } = render(<CountryFlag code="SG" label="Singapore" />);
    expect(getByRole('img', { name: 'Singapore' })).toHaveAttribute('title', 'Singapore');
  });

  it('with text: the flag is decorative, the text names the place, in one inline-flex label', () => {
    const { container, queryByRole } = render(<CountryFlag code="sg">Singapore</CountryFlag>);
    const label = container.firstElementChild as HTMLElement;
    expect(label.textContent).toBe('🇸🇬Singapore');
    expect(queryByRole('img')).toBeNull();
    expect(label.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(label.lastElementChild?.tagName).toBe('BDI');
    expect(label.lastElementChild?.textContent).toBe('Singapore');
  });

  it('with text and no flag: the text alone; RTL text keeps its own direction in the bdi', () => {
    const { container } = render(<CountryFlag code="x1">Somewhere</CountryFlag>);
    expect(container.textContent).toBe('Somewhere');
    expect(container.querySelector('[aria-hidden]')).toBeNull();
    const rtl = render(<CountryFlag code="EG">مصر</CountryFlag>).container.firstElementChild as HTMLElement;
    expect(rtl.firstElementChild?.textContent).toBe('🇪🇬');
    expect(rtl.querySelector('bdi')?.textContent).toBe('مصر');
  });

  it('renders nothing for an unknown code', () => {
    for (const code of [undefined, null, '', 'S', 'SGP', '1x', ' sg']) {
      const { container } = render(<CountryFlag code={code} />);
      expect(container).toBeEmptyDOMElement();
    }
  });
});

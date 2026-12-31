// A number is asked in a number field: NumberField, or NumberTextField where the form keeps text. A TextField with a number
// keyboard takes letters, so it is only for what is no single number: a code, a PIN, a date, a time, an amount of money, a
// list of ports. A new one of those is named here with its reason.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..', '..');

const NOT_A_NUMBER: Record<string, string> = {
  'kit/forms/AmountField.tsx': 'an amount of money',
  'kit/forms/OtpField.tsx': 'a one-time code',
  'kit/forms/more.term.tsx': 'a time (TimeField)',
  'kit/forms/DateField.term.tsx': 'a date',
  'kit/forms/DateTimeField.term.tsx': 'a date and a time',
  'kit/pick/WhenPick.tsx': 'a date and a time',
  'shell/LockScreen.tsx': 'a PIN',
  'pages/account/parts/LockSheet.tsx': 'a PIN',
  'pages/computers/parts/Firewall.tsx': 'a list of ports and ranges',
};

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx$/.test(e.name) && !/\.(test|spec|cases)\.tsx$/.test(e.name) ? [join(dir, e.name)] : []));

describe('numbers are asked in a number field', () => {
  const found = files(SRC).filter((f) => /inputMode=(?:"(?:numeric|decimal)"|\{[^}]*'(?:numeric|decimal)')/.test(readFileSync(f, 'utf8'))).map((f) => relative(SRC, f).replaceAll('\\', '/'));

  it('no text field takes a number', () => {
    expect(found.filter((f) => !(f in NOT_A_NUMBER)), 'use NumberTextField from @kit (or name what it is in NOT_A_NUMBER)').toEqual([]);
  });

  it('every exception is still there', () => {
    expect(Object.keys(NOT_A_NUMBER).filter((f) => !found.includes(f)), 'drop it from NOT_A_NUMBER').toEqual([]);
  });
});

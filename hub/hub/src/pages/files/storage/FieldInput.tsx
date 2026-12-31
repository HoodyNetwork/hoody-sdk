// One field of a storage: a secret is masked and never prefilled, every other kind is the kit's own field. A value the connect body
// would refuse says so here, at the field.
import { Checkbox, NumberTextField, SecretInput, Select, TextField } from '@kit';
import type { ReactNode } from 'react';
import { addressHasCredentials, boolShown, portOk, tokenText, validName } from './logic';
import type { Field } from './providers';
import { fieldHelp, fieldLabel, type Key, type T } from './words';

/** The shape of an address, by the field's key: the same in every language. */
const ADDRESS_EXAMPLE: Partial<Record<string, string>> = { host: 'files.example.com', url: 'https://cloud.example.com/dav', endpoint: 'https://s3.example.com' };

export function FieldInput({ t, f, value, onChange, resetKey, needsMissing, locked, missing: empty, action }: {
  t: T; f: Field; value: string; onChange: (v: string) => void; resetKey: unknown; needsMissing: boolean; locked: boolean;
  /** Why it cannot stay as it is, told by the window ("Password is missing."). */
  missing?: string | undefined;
  /** One small action on the label's line (another way in). */
  action?: ReactNode;
}) {
  const label = fieldLabel(t, f);
  const help = fieldHelp(t, f);
  const missing = needsMissing && value.trim() !== '' && f.needs ? t(`f.${f.key}.needs` as Key) : empty;
  if (f.kind === 'secret') {
    return <SecretInput label={label} description={help} value={value} onChange={onChange} isRequired={f.required} resetKey={resetKey} errorMessage={missing} isDisabled={locked} labelAction={action} />;
  }
  if (f.kind === 'pem' || f.kind === 'token') {
    const bad = f.kind === 'token' && value.trim() !== '' && tokenText(value) === null;
    // A private key or a token spans lines: the kit's multiline secret field, masked until the person shows it.
    return <SecretInput multiline placeholder={t('add.paste.here')} label={label} description={help} value={value} onChange={onChange} isRequired={f.required} resetKey={resetKey} errorMessage={missing ?? (bad ? t('f.token.bad') : undefined)} isDisabled={locked} labelAction={action} />;
  }
  if (f.kind === 'select') return <Select label={label} description={help} value={value || undefined} onChange={onChange} options={(f.options ?? []).map((o) => ({ value: o, label: o }))} isDisabled={locked} />;
  if (f.kind === 'boolean') return <Checkbox label={label} description={help} isSelected={boolShown(value, f.default)} onChange={(on) => onChange(on ? 'true' : 'false')} isDisabled={locked} />;
  const bad = (f.kind === 'number' && value.trim() !== '' && !portOk(value.trim())) || (f.kind === 'int' && value.trim() !== '' && !/^\d{1,15}$/.test(value.trim()));
  if (f.kind === 'number' || f.kind === 'int') {
    return (
      <NumberTextField
        label={label}
        description={help}
        minValue={f.kind === 'number' ? 1 : 0}
        maxValue={f.kind === 'number' ? 65535 : undefined}
        value={value}
        onChange={onChange}
        isRequired={f.required}
        errorMessage={bad ? t(f.kind === 'int' ? 'f.int.bad' : 'f.port.help') : missing}
        isDisabled={locked}
      />
    );
  }
  const creds = !!f.address && addressHasCredentials(value);
  const notName = !!f.name && value.trim() !== '' && !validName(value.trim());
  return (
    <TextField
      label={label}
      description={help}
      placeholder={f.address ? ADDRESS_EXAMPLE[f.key] : undefined}
      value={value}
      onChange={onChange}
      isRequired={f.required}
      errorMessage={creds ? t('f.address.creds') : notName ? t('f.client_id.bad') : missing}
      isDisabled={locked}
    />
  );
}


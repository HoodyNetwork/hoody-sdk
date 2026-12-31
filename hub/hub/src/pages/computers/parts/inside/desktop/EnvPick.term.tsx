// The environment of a desktop in the terminal: the labelled field and the first choice, in words, without the signs.
import { Button, hubLocale, Row, Select, Stack, useStrings } from '@kit';
import { Text } from '@term/prim';
import { DESKTOP_ENV_PROGRAMS } from '../../../desktop';
import page from '../../../strings.en.json';
import type * as Web from './EnvPick';
import strings from './strings.en.json';

export const eitherOf: typeof Web.eitherOf = (envs) => new Intl.ListFormat(hubLocale(), { type: 'disjunction' }).format(envs.map((e) => e.label));

export const useMissingLine: typeof Web.useMissingLine = () => {
  const t = useStrings(strings);
  const tp = useStrings(page);
  return (e) => {
    if (e.installed !== false) return undefined;
    const pack = DESKTOP_ENV_PROGRAMS[e.id]?.pack;
    return pack ? t('get', { command: `sudo apt install ${pack}` }) : tp('desktop.env.notInstalled');
  };
};

export const EnvPick: typeof Web.EnvPick = ({ envs, value, isDisabled, onChange }) => {
  const t = useStrings(page);
  const missing = useMissingLine();
  return (
    <Select<string>
      letters={false}
      label={t('desktop.env')}
      value={value}
      placeholder={eitherOf(envs)}
      isDisabled={isDisabled}
      onChange={onChange}
      options={envs.map((e) => {
        const description = missing(e);
        return { value: e.id, label: e.label, ...(description ? { description, isDisabled: true } : {}) };
      })}
    />
  );
};

export const FirstDesktop: typeof Web.FirstDesktop = ({ n, envs, onOpen }) => {
  const t = useStrings(strings);
  const missing = useMissingLine();
  const first = envs.find((e) => e.installed !== false);
  return (
    <Stack gap={2}>
      <Text bold>{t('first', { n })}</Text>
      <Row wrap>
        {envs.map((e) => (
          <Button key={e.id} variant={e === first ? 'primary' : 'secondary'} isDisabled={e.installed === false} disabledReason={missing(e) ?? ''} onPress={() => onOpen(e.id)}>{e.label}</Button>
        ))}
      </Row>
    </Stack>
  );
};

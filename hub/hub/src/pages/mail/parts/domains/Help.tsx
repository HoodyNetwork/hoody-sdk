// Short answers under a domain's setup steps, each a closed question so the steps stay the page: in what order, what
// to do when email arrives elsewhere today, how to tell it worked, why a record reads not found (only while one does),
// and whether the records may go later. Every answer says only what the API docs say (api/mail/domains.mdx: "Set up a
// custom domain", "Domain states and DNS checks", "Proof lapse").
import { Disclosure, RowNote, Stack, SubSection, useStrings } from '@kit';
import type { Domain } from '../../logic';
import strings from './Domains.strings.en.json';

/** `setup`: a step is still the person's to do (the order and how-to answers show only then). */
export function DomainHelp({ d, setup }: { d: Domain; setup: boolean }) {
  const t = useStrings(strings);
  const notFound = (d.records ?? []).some((r) => r.ok === false);
  return (
    <SubSection title={t('help.title')}>
      <Stack gap={0}>
        {setup && (
          <Disclosure title={t('help.order.q')} level={4}>
            <RowNote>{t('help.order.a')}</RowNote>
          </Disclosure>
        )}
        {setup && d.mxState !== 'ok' && (
          <Disclosure title={t('help.elsewhere.q')} level={4}>
            <RowNote>{t('help.elsewhere.a')}</RowNote>
          </Disclosure>
        )}
        {setup && (
          <Disclosure title={t('help.worked.q')} level={4}>
            <RowNote>{t('help.worked.a')}</RowNote>
          </Disclosure>
        )}
        {notFound && (
          <Disclosure title={t('help.notFound.q')} level={4}>
            <RowNote>{t('help.notFound.a', { domain: d.name })}</RowNote>
          </Disclosure>
        )}
        <Disclosure title={t('help.keep.q')} level={4}>
          <RowNote>{t('help.keep.a')}</RowNote>
        </Disclosure>
      </Stack>
    </SubSection>
  );
}

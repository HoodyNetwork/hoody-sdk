// Account-level next actions shown under the arrival card (AI setup, email, domains, referrals, Hub app install).
import { isFramed, useCan } from '@core';
import { Heading, Icon, Link, Row, Stack, usePageLink, useStrings, type IconName } from '@kit';
import { lazy, Suspense } from 'react';
import { links as ai } from '../ai/links';
import { links as mail } from '../mail/links';
import { links as domains } from '../domains/links';
import { links as guide } from '../guide/links';
import { links as referrals } from '../referrals/links';
import { useOptions } from './data';
import strings from './strings.en.json';

const InstallApp = lazy(() => import('@shell/install/InstallApp').then((m) => ({ default: m.InstallApp })));

/** Render the available account setup links and app install prompt. */
export function Opportunities({ ready = false }: { ready?: boolean }) {
  const t = useStrings(strings);
  const account = useCan('account') && !isFramed();
  const canRead = useCan('mail.read');
  const canManage = useCan('mail.manage');
  const mailPage = usePageLink('mail');
  const domainPage = usePageLink('domains');
  const referralPage = usePageLink('referrals');
  const aiPage = usePageLink('ai');
  const guidePage = usePageLink('guide');
  const { mailbox, domain } = useOptions(account && !!mailPage && canRead && canManage, account && !!domainPage);
  if (!account) return null;
  // Models & keys needs a running computer. The Guide's AI connection instructions work before one exists.
  const options: { href: string; text: string; icon: IconName }[] = [];
  if (ready && aiPage) options.push({ href: ai.connect(), text: t('do.ai'), icon: 'sparkle' });
  else if (guidePage) options.push({ href: guide.door('ai'), text: t('do.aiGuide'), icon: 'sparkle' });
  if (mailbox) options.push({ href: mail.newMailbox, text: t('do.mail'), icon: 'mail' });
  if (domain) options.push({ href: domain === 'find' ? domains.find : domains.list, text: t(domain === 'find' ? 'do.find' : 'do.domains'), icon: 'globe' });
  if (referralPage) options.push({ href: referrals.page, text: t('do.friends'), icon: 'share' });
  return (
    <>
      {options.length > 0 && (
        <Stack gap={2}>
          <Heading>{t('do.title')}</Heading>
          <Row gap={4} wrap>
            {options.map(({ href, text, icon }) => (
              <Link key={href} variant="plain" href={href}>
                <Row gap={2}><Icon name={icon} size="sm" /><span>{text}</span><Icon name="arrow-right" size="sm" /></Row>
              </Link>
            ))}
          </Row>
        </Stack>
      )}
      <Suspense fallback={null}><InstallApp placement="home" /></Suspense>
    </>
  );
}

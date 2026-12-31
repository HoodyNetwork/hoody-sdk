// "Use it from your own program": a mailbox's ID, the way to a key with only email's rights, and one call that reads and
// one that sends, ready to copy. The calls are the Hoody SDK's own (hoody.api.mail).
import { CodeBlock, CopyField, Drawer, FormSection, LinkButton, Row, RowNote, currentPlatformHosts, platformText, useStrings } from '@kit';
import { links as keys } from '../../keys/links';
import { sendingMode, type Mailbox } from '../logic';
import strings from '../strings.en.json';
import { receiveOnlyText, roleAllows, useFreeServerWay, useMailCtx } from './common';

const INSTALL = 'npm install hoody-sdk';
const read = (id: string) => `import { HoodyClient } from 'hoody-sdk';

const hoody = new HoodyClient({
  baseURL: 'https://api.hoody.com',
  token: process.env.HOODY_TOKEN
});

const { data } = await hoody.api.mail.messages.list({
  mailbox_id: '${id}',
  folder: 'inbox',
  limit: 10
});
for (const email of data.items) {
  console.log(email.from, email.subject);
}`;
const send = (id: string) => `await hoody.api.mail.send(
  '${id}',
  {
    to: ['you@example.com'],
    subject: 'Hello',
    text: 'Sent from my program.'
  },
  { idempotencyKey: crypto.randomUUID() }
);`;

export function OwnProgram({ m, onClose }: { m: Mailbox; onClose: () => void }) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const way = useFreeServerWay();
  const hosts = currentPlatformHosts();
  // Why there is no example that sends: the person only reads this mailbox, or the account cannot send.
  const noSend = !roleAllows(m.role, 'edit') ? t('own.noEdit') : sendingMode(ctx.usage) === 'none' ? receiveOnlyText(t, ctx.usage, way) : undefined;
  return (
    <Drawer sign="mail" resizeKey="mail-own-program" overlayId="mail-own-program" size="md" isOpen onOpenChange={(o) => { if (!o) onClose(); }}
      title={t('own.open')} subtitle={t('own.sub', { address: m.address ?? '' })} cancel={false}>
      <FormSection title={t('own.keyTitle')} description={t(noSend === undefined ? 'own.keyNote' : 'own.keyRead')}>
        <Row><LinkButton href={keys.createFor(noSend === undefined ? 'mail-send' : 'mail-read')} leaveDrawer variant="secondary" icon="key">{t('own.key')}</LinkButton></Row>
      </FormSection>
      <FormSection title={t('own.install')}>
        <CodeBlock code={INSTALL} label={t('own.install')} lang="shell" prompt wrap />
      </FormSection>
      <FormSection title={t('own.read')}>
        <CodeBlock code={platformText(read(m.id), hosts)} label={t('own.read')} lang="js" wrap copyLabel={t('own.read')} />
      </FormSection>
      <FormSection title={t('own.send')}>
        {noSend === undefined ? <CodeBlock code={platformText(send(m.id), hosts)} label={t('own.send')} lang="js" wrap copyLabel={t('own.send')} /> : <RowNote>{noSend}</RowNote>}
      </FormSection>
      <FormSection title={t('own.id')} description={t('own.idNote')}>
        <CopyField published value={m.id} copyName={t('own.id')} />
      </FormSection>
    </Drawer>
  );
}

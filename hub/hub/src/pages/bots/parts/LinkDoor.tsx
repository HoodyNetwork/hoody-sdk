// "How to use it" for one address of a Bot link: the address to copy, Open and an inline QR code for the chat page,
// and connect examples for program addresses. Examples read the key from HOODY_BOT_KEY rather than holding a real key.
import { Band, CodeBlock, CopyField, Drawer, InlineActions, LinkButton, QrCode, Stack, SubSection, Why, qrMatrix, useStrings } from '@kit';
import { useMemo } from 'react';
import { DOOR_EXAMPLES, SNIPPET_LANG, snippets, type AddressKind } from '../logic';
import { pageFaq } from '../faq';
import strings from '../strings.en.json';
import { launcherSaveOrigin, saveLauncher } from './launcher';

export interface Door {
  id: AddressKind;
  value: string;
  open?: string;
}

/** Drawer showing one Bot link address, optional inline QR code or HTML launcher, and language connect snippets. */
export function DoorDrawer({ open, door, base, label, onClose, visitorsOff = false }: { open: boolean; door: Door | null; base: string; botName: string; label: string; onClose: () => void; visitorsOff?: boolean }) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  const kind = door ? t(`addr.kind.${door.id}`) : '';
  const examples = door ? DOOR_EXAMPLES[door.id] : [];
  const code = door && examples.length > 0 ? snippets(base, label) : null;
  const saveFrom = door?.id === 'chat' && door.open ? launcherSaveOrigin(door.open, null) : null;
  const chatQr = useMemo(() => (door?.id === 'chat' ? qrMatrix(door.value) : null), [door]);
  const subtitle = door === null ? '' : examples.length > 0 ? t('connect.desc') : door.id === 'chat' ? t(saveFrom ? 'door.desc.chatSave' : 'door.desc.chat') : t('door.desc.skill');
  return (
    <Drawer sign="web"
      overlayId="bots-link-door-drawer"
      resizeKey="bots-link-door"
      isOpen={open && door !== null}
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title={t('door.title', { kind })}
      subtitle={subtitle}
      actions={
        door?.open ? (
          <LinkButton href={door.open} size="sm" iconEnd="external" aria-label={t(door.id === 'chat' ? 'link.any.open.chat' : 'link.any.open.skill')}>
            {t('link.open')}
          </LinkButton>
        ) : undefined
      }
    >
      <Stack gap={4}>
        {visitorsOff && <Band size="table" /* noDetails: the link's own visitors setting, said in words */>{t('keys.visitorsOff')}</Band>}
        {/* plain: an address a program calls is copied, not opened (only the chat page and the skill file open). */}
        {door && <CopyField label={t('link.address')} value={door.value} plain={door.open === undefined} />}
        {saveFrom && <InlineActions actions={[{ id: 'door-save-html', label: t('link.any.save.chat'), icon: 'download', onPress: () => void saveLauncher(saveFrom, null) }]} />}
        {chatQr && (
          <SubSection title={t('link.door.qrTitle')}>
            <QrCode matrix={chatQr} label={t('keyShare.qrPlainLabel')} size="lg" logo="bot" secret={false} />
          </SubSection>
        )}
        {/* Each example under its own visible title: a CodeBlock's label only names it to assistive tech. */}
        {code &&
          examples.map((k) => (
            <SubSection key={k} title={t(`connect.kind.${k}`)}>
              <CodeBlock label={t(`connect.kind.${k}`)} code={code[k]} lang={SNIPPET_LANG[k]} wrap={false} />
            </SubSection>
          ))}
        {/* Who can use the address, closed, then the links question. */}
        <Why question={t('door.why')} faq={{ item: byId.linkKeys, label: t('link.any.more') }}>
          {t(door?.open === undefined ? 'door.whyText.call' : 'door.whyText.open')}
        </Why>
      </Stack>
    </Drawer>
  );
}

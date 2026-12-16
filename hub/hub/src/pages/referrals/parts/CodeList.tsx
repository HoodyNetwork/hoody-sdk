// Row list of referral codes: each row shows the code with its dot-word status,
// the complete signup address (or blocked note / code kind) in quiet meta, and
// frameless Copy icon + ⋯ menu for active earning codes.
import {
  ActionMenu, CopyButton, ExtLink, Row, SettingGroup, SettingRow, StatusPill, webAddress, type MenuEntry,
} from '@kit';
import { useState, type ReactNode } from 'react';
import type { Code } from '../logic';
import type { T } from './types';

type Props = {
  t: T;
  codes: Code[];
  copy: boolean;
  release?: (code: string, close: () => void) => ReactNode;
};

/** Keep the complete link with its code and all available controls on the action edge. */
export function CodeList({ t, codes, copy, release }: Props) {
  const [retiring, setRetiring] = useState<string | null>(null);
  return (
    <>
      <SettingGroup>
        {codes.map((c) => {
          const blocked = c.state === 'blocked';
          const active = copy && c.state === 'active';
          const link = active && c.link && webAddress(c.link) ? c.link : null;
          const menu: MenuEntry[] = active
            ? [
                { id: 'code', icon: 'copy', label: t('code.copyOnly'), description: t('code.typed'), copy: c.code, onAction: () => undefined },
                ...(release
                  ? [{ id: 'retire', icon: 'trash' as const, label: t('release.action'), description: t('tip.release'), tone: 'danger' as const, opens: true, onAction: () => setRetiring(c.code) }]
                  : []),
              ]
            : [];
          const help = blocked
            ? t('code.blockedNote')
            : link
              ? <ExtLink url={link} icon={false} />
              : !copy
                ? t(c.kind === 'vanity' ? 'code.custom' : 'code.main')
                : undefined;
          return (
            <SettingRow
              key={c.code}
              data-code={c.code}
              label={
                <Row gap={2} align="center" wrap>
                  <code dir="ltr" translate="no">{c.code}</code>
                  {blocked ? (
                    <StatusPill plain dot tone="warn">{t('code.blocked')}</StatusPill>
                  ) : copy ? (
                    <StatusPill plain dot tone="ok">{t('code.active')}</StatusPill>
                  ) : null}
                </Row>
              }
              help={help}
              actions={active ? (
                <>
                  {link ? <CopyButton variant="icon" text={link} label={t('link.copyCode', { code: c.code })} /> : null}
                  {menu.length > 0 && <ActionMenu plain size="sm" label={t('code.actions', { code: c.code })} items={menu} />}
                </>
              ) : null}
            />
          );
        })}
      </SettingGroup>
      {retiring && codes.some((c) => c.code === retiring && c.state === 'active') &&
        release?.(retiring, () => setRetiring(null))}
    </>
  );
}

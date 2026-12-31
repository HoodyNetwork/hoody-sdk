// Row list of referral codes: each row shows the code with its dot-word status,
// the complete signup address (or blocked note / code kind) in quiet meta, and
// Copy and the menu for active earning codes.
import {
  ActionMenu, CopyButton, ExtLink,
  useGo, usePathname, useSearch, useWindow, webAddress, type MenuEntry,
} from '@kit';
import { Rows, ThingRow } from '@kit/look';
import type { ReactNode } from 'react';
import type { Code } from '../logic';
import type { T } from './types';

type Props = {
  t: T;
  codes: Code[];
  copy: boolean;
  release?: (code: string, close: () => void) => ReactNode;
};

export function CodeList(props: Props) {
  return props.copy && props.release ? <EditableCodes {...props} /> : <CodeRows {...props} />;
}

function EditableCodes({ release, ...props }: Props) {
  const [open] = useWindow('retire');
  const search = useSearch();
  const path = usePathname();
  const go = useGo();
  // Publish the selection and its window together, preserving the Monthly sort.
  const select = (code?: string) => {
    const params = new URLSearchParams(search);
    if (code) {
      params.set('win', 'retire');
      params.set('sel', code);
    } else {
      params.delete('win');
      params.delete('sel');
    }
    go(params.size ? `${path}?${params}` : path, { keepScroll: true });
  };
  const selected = open && props.codes.find((c) => c.kind === 'vanity' && c.state === 'active' && c.code === search.sel);
  return (
    <>
      <CodeRows {...props} retire={select} />
      {selected && release?.(selected.code, () => select())}
    </>
  );
}

function CodeRows({ t, codes, copy, retire }: Props & { retire?: (code: string) => void }) {
  return (
    <Rows>
      {codes.map((c) => {
        const blocked = c.state === 'blocked';
        const active = copy && c.state === 'active';
        const link = active && c.link && webAddress(c.link) ? c.link : null;
        const menu: MenuEntry[] = active
          ? [
              { id: 'code', icon: 'copy', label: t('code.copyOnly'), description: t('code.typed'), copy: c.code, onAction: () => undefined },
              ...(retire
                ? [{ id: 'retire', icon: 'trash' as const, label: t('release.action'), description: t('tip.release'), tone: 'danger' as const, opens: true, onAction: () => retire(c.code) }]
                : []),
            ]
          : [];
        return (
          <ThingRow
            key={c.code}
            sign={blocked ? 'lock' : 'web'}
            name={c.code}
            line={blocked ? t('code.blockedNote') : link ? <ExtLink url={link} icon={false} /> : t(c.kind === 'vanity' ? 'code.custom' : 'code.main')}
            state={blocked ? { tone: 'wait', label: t('code.blocked') } : copy ? { tone: 'on', label: t('code.active') } : undefined}
            actions={menu.length > 0 && (
              <>
                {link && <CopyButton variant="icon" text={link} label={t('link.copyCode', { code: c.code })} />}
                <ActionMenu label={t('code.actions', { code: c.code })} items={menu} />
              </>
            )}
          />
        );
      })}
    </Rows>
  );
}

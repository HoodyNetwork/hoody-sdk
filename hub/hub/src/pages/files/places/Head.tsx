// The head of every Files screen: the Hub's one page head (kit/look PageLead), filled from what the page says about itself.
import { Button, IconButton, useGo, type PageHeaderProps, type PixelSignName } from '@kit';
import { LookPage, PageLead } from '@kit/look';
import { NameMenuScope } from '@kit/overlays/NameMenu';
import type { ReactNode } from 'react';
import s from './desk.module.css';

/** `sign`: what the page is about, where it is one folder. */
export type FilesHead = PageHeaderProps & { title: string; sign?: PixelSignName; /** Instead of the sign: a storage service's own mark. */ mark?: ReactNode; /** The page's one yellow button where the page draws it itself (a folder's Upload): last in the head, on a phone its sign alone when there is no more room. */ main?: ReactNode };

/** `back`: the way to the list of places, where it is not beside the page (a phone). */
export function FilesPage({ header, back, children }: { header: FilesHead; back?: { label: string; href: string } | undefined; children: ReactNode }) {
  const go = useGo();
  const { primary } = header;
  return (
    // Around the whole page: an open folder draws its menu into the head from below (view.tsx).
    <NameMenuScope><LookPage className={s.page}>
      <PageLead
        // One line where the page is a folder in full height; a page with a sentence has it under its title.
        low={header.subtitle == null}
        sign={header.sign ?? 'folder'}
        title={header.title}
        why={header.subtitle ?? header.context ?? header.meta}
        {...(back ? { mark: <IconButton icon="chevron-left" label={back.label} onPress={() => go(back.href)} /> } : header.mark ? { mark: header.mark } : {})}
        more={<>{header.menu}{header.actions}</>}
        action={primary ? (
          <Button variant="primary" {...(primary.icon === 'plus' ? { icon: 'plus' as const } : {})} onPress={primary.onPress} busy={primary.busy ?? false} isDisabled={primary.isDisabled ?? false} {...(primary.disabledReason ? { disabledReason: primary.disabledReason } : {})}>{primary.label}</Button>
        ) : header.main}
      />
      {children}
    </LookPage></NameMenuScope>
  );
}

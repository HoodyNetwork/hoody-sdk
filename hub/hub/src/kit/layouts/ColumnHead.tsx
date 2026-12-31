import type { ReactNode } from 'react';
import { cx } from '../controls/Button';
import { latinDir } from '../data/latinDir';
import { plainText } from '../overlays/InfoTip';
import { Breadcrumbs, HeadControls, type PageHeaderProps, PrimaryButton, TitleText, useHead } from './PageHeader';
import head from './PageHeader.module.css';
import s from './ColumnHead.module.css';

export type ColumnHeadProps = PageHeaderProps & {
  count?: ReactNode;
  /** A second column beside the page's own head names its content with an h2. */
  level?: 1 | 2;
};

/** The page title and controls at the top of a list or navigation rail. */
export function ColumnHead({ title, titleFacts, count, meta, leading, subtitle, context, breadcrumbs, search, actions, menu, primary, primaryQuiet, className, level = 1 }: ColumnHeadProps) {
  const { ref, overflow } = useHead(level === 2);
  const Heading = level === 1 ? 'h1' : 'h2';
  const name = plainText(title);
  const sentence = typeof subtitle === 'string';
  return (
    <div className={cx(s.column, className)} data-column-head="" ref={ref} data-head-count={count != null ? '' : undefined}>
      <header className={cx(head.row, s.row)} data-head-row="" data-column-row="">
        <span className={head.gap} data-head-gap="" aria-hidden="true"><span className={head.signSize} /><span className={head.searchSize} /></span>
        {leading && <span className={s.mark} data-head-mark="">{leading}</span>}
        <Heading className={cx(head.titles, s.title)} dir={latinDir(title)} title={name || undefined} tabIndex={-1} data-hub-title="">
          <TitleText title={title} facts={titleFacts} />
        </Heading>
        {count != null && <span className={head.count}>{count}</span>}
        {meta && <div className={cx(head.meta, s.meta)}>{meta}</div>}
        <div className={head.tabs} data-head-slot="tabs" />
        <div className={head.tools} data-head-slot="tools" data-head-search={search ? '' : undefined}>{search}</div>
        <HeadControls actions={actions} menu={menu} name={name} tip={sentence ? subtitle : undefined} overflow={overflow} />
        {primary && <div className={head.primary}><PrimaryButton action={primary} quiet={primaryQuiet} size="sm" inHead /></div>}
      </header>
      {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
      {!sentence && subtitle && <div className={s.quiet}>{subtitle}</div>}
      {context && <div className={s.quiet}>{context}</div>}
    </div>
  );
}

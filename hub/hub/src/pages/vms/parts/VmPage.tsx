// The page of one VM in the browser: the Hub's one page head (sign, name, a line with its state and its computer), then its
// parts, each on a card, as a computer's page has them. It takes what the kit's DetailPage takes, so VmScreen describes the VM
// once and the terminal keeps the kit's own page (VmPage.term.tsx).
import { Button, StateBody, Tabs, useGo, useMedia, useSearchParam, useStrings, type DetailPage } from '@kit';
import { LookPage, PageLead, Surface } from '@kit/look';
import { WayBackContext } from '@kit/look/places';
import { NamedMenu } from '@kit/overlays/NameMenu';
import { useContext, type ComponentProps } from 'react';
import { links } from '../links';
import strings from '../strings.en.json';
import s from './Vm.module.css';

/** The parts that bring a card of their own. */
const OWN_CARD = new Set(['overview']);

export function VmPage({ header, menu, notice, state, tabs, tabParam = 'tab', children }: ComponentProps<typeof DetailPage>) {
  const narrow = useMedia('(width < 768px)');
  const t = useStrings(strings);
  const go = useGo();
  const way = useContext(WayBackContext);
  const [tab, setTab] = useSearchParam(tabParam);
  const name = typeof header.title === 'string' ? header.title : '';
  const main = header.primary;
  const open = tabs?.find((x) => x.id === tab) ?? tabs?.[0];
  const line = <span className={s.headLine}>{header.meta}{header.subtitle ? <span>{header.subtitle}</span> : null}</span>;
  const body = open && !OWN_CARD.has(open.id) ? <Surface className={s.part ?? ''}>{open.content}</Surface> : open?.content ?? children;
  return (
    <LookPage>
      <WayBackContext value={way ?? { name: t('vm.crumb'), back: () => go(links.list) }}><PageLead
        title={name}
        sign="vm"
        // The arrow back to the list stands in the sign's place; a phone's head has an arrow of its own (to where one came
        // from, else to the list).
        {...(header.leading && !narrow ? { mark: header.leading } : {})}
        why={line}
        more={<>{header.actions}{menu?.length ? <NamedMenu items={menu} about={{ name, sign: 'vm' }} /> : null}</>}
        short={main?.label === t('vm.openScreen') ? t('tab.screen') : main?.label} shortStays
        action={main ? (
          <Button
            variant={header.primaryQuiet ? 'secondary' : 'primary'}
            busy={main.busy ?? false}
            isDisabled={main.isDisabled ?? false}
            {...(main.isDisabled && main.disabledReason ? { disabledReason: main.disabledReason } : {})}
            onPress={main.onPress}
          >
            {main.label}
          </Button>
        ) : undefined}
      /></WayBackContext>
      {/* On a phone the head is one row: the line stands under it. */}
      {narrow ? line : null}
      {notice}
      {tabs && open ? <Tabs onPage items={tabs.map(({ id, label }) => ({ id, label }))} value={open.id} onChange={(id) => setTab(id === tabs[0]?.id ? undefined : id)} label={name} sticky /> : null}
      <div data-head-main="" role={open ? 'region' : undefined} aria-label={open?.label} key={open?.id}>
        <StateBody state={state}>{body}</StateBody>
      </div>
    </LookPage>
  );
}

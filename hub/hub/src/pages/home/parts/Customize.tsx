// The Customize Home drawer: the "Cards on Home" section (which cards show and in what order) first, then the section
// that adds a web widget (`add`). Reorder by dragging a row's grip, with the move buttons, or Alt+Up/Down on a row
// (widgets/OrderList).
import { FormSection, Button, Drawer, DrawerCancel, Stack, Switch, useStrings } from '@kit';
import { LookChoice } from '@kit/look';
import type { ReactNode } from 'react';
import { OrderList } from '../widgets';
import { CardsList } from './CardsList';
import { LAYOUT_IN_MEMORY } from './customizeWords';
import looksStrings from './looks.strings.en.json';
import startStrings from './start.strings.en.json';
import strings from '../strings.en.json';

interface Props {
  all: readonly { key: string; title: string }[];
  hiddenKeys: ReadonlySet<string>;
  onToggle: (key: string, show: boolean) => void;
  onMove: (key: string, delta: -1 | 1) => void;
  onMoveTo: (key: string, to: number) => void;
  /** The Add a web widget section, under the list. */
  add?: ReactNode;
  /** An address or a name stands there and is not added yet: every way out asks first, Done too. */
  addFilled?: boolean;
  /** The Start here card, while it applies: it has no place among the cards (it stands above them), only a switch. */
  start?: { shown: boolean; onToggle: (show: boolean) => void };
  /** The Hub's looks, where Home's head has the button for them: the same choice first here, and whether the button shows. */
  looks?: { shown: boolean; onToggle: (show: boolean) => void };
  onReset: () => void;
  /** A theme arranges Home: Reset goes back to the theme's arrangement, and says so. */
  themed?: boolean;
  /** Nothing to reset: no order, hide or show of the person's own. Reset is then off (it would change nothing). */
  isDefault?: boolean;
  onDone: () => void;
}

/** Put card order and widget controls in one drawer, with their own section boundaries. */
export function Customize({ all, hiddenKeys, onToggle, onMove, onMoveTo, add, addFilled = false, start, looks, onReset, themed = false, isDefault = false, onDone }: Props) {
  const t = useStrings(strings);
  const tl = useStrings(looksStrings);
  const ts = useStrings(startStrings);
  return (
    <Drawer overlayId="home-customize-drawer" resizeKey="home-customize" sign="bot"
      isOpen
      onOpenChange={(open) => !open && onDone()}
      dirty={addFilled}
      guardParams={['customize']}
      size={LAYOUT_IN_MEMORY ? 'sm' : 'md'}
      title={t('customize.title')}
      subtitle={LAYOUT_IN_MEMORY ? t('customize.body.term') : all.length > 0 ? t('customize.body') : undefined}
      footer={
        <>
          <Button variant="ghost" onPress={onReset} isDisabled={isDefault}>
            {themed ? t('customize.resetTheme') : t('customize.reset')}
          </Button>
          <DrawerCancel variant="primary" label={t('customize.done')} />
        </>
      }
    >
      <Stack gap={LAYOUT_IN_MEMORY ? 4 : 0}>
        {start && <Switch label={ts('title')} description={ts('customize')} isSelected={start.shown} onChange={start.onToggle} />}
        {looks && (
          <FormSection title={tl('title')}>
            <LookChoice />
            <Switch label={tl('onHome')} isSelected={looks.shown} onChange={looks.onToggle} />
          </FormSection>
        )}
        {/* The terminal drawer holds this one list (no web widget can be added there): the drawer's own title names it,
            so no section heading or rule is stacked under the drawer's (parts/CardsList). */}
        {LAYOUT_IN_MEMORY ? (
          <CardsList all={all} hiddenKeys={hiddenKeys} onToggle={onToggle} onMove={onMove} onMoveTo={onMoveTo} />
        ) : all.length > 0 && (
          <FormSection title={t('customize.cards')} description={t('customize.move')}>
            <OrderList all={all} hiddenKeys={hiddenKeys} onToggle={onToggle} onMove={onMove} onMoveTo={onMoveTo} />
          </FormSection>
        )}
        {add}
      </Stack>
    </Drawer>
  );
}

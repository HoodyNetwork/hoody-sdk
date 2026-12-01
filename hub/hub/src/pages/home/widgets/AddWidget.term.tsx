// Terminal: no web page can be drawn inside a terminal card (UrlFrame.term.tsx shows only "This site can't be shown
// here."), so the "Add a web widget" form is left out of Customize. One line says where web widgets are added, with the
// web Hub's address of this drawer (a hand-off: open, copy or scan). A widget already in the stored layout still shows
// its address card, whose menu opens the page in the browser.
import { Handoff, useStrings } from '@kit';
import { links } from '../links';
import strings from '../strings.en.json';
import type * as Web from './AddWidget';

export const AddWidget: typeof Web.AddWidget = () => {
  const t = useStrings(strings);
  return <Handoff size="line" to={links.customize} reason={t('customize.web.term')} />;
};

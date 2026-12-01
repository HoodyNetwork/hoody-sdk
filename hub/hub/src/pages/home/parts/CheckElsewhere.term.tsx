// The check cannot start in a terminal: one line says so and gives this page's address in a browser, with its copy.
import { Handoff, useStrings } from '@kit';
import { links as home } from '../links';
import strings from '../strings.en.json';
import type * as Web from './CheckElsewhere';

export const CheckElsewhere: typeof Web.CheckElsewhere = () => {
  const t = useStrings(strings);
  return <Handoff size="line" to={home.setup} reason={t('setup.check.terminal')} />;
};

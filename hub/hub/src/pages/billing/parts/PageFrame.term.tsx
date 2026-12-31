// The page's frame in the terminal: the kit's detail page, with its own header and view bar.
import { DetailPage } from '@kit';
import type * as Web from './PageFrame';

export const BillingLead: typeof Web.BillingLead = () => <></>;

export const PageFrame: typeof Web.PageFrame = ({ title: _title, sign: _sign, action: _action, short: _short, more: _more, waiting: _waiting, ...page }) => <DetailPage {...page} />;

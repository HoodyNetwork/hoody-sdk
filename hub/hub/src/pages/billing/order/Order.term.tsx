// The terminal keeps the checkout as it was: a table of words, and the payment in the web Hub.
import type * as Web from './Order';

export type { OrderAdds, OrderSale, OrderTerm, RenewOff, Setup } from './Order';

export const ORDER = false;
export const orderWindow: typeof Web.orderWindow = undefined;
export const OrderArt: typeof Web.OrderArt = () => <></>;
export const OrderBody: typeof Web.OrderBody = () => <></>;
export const OrderDone: typeof Web.OrderDone = () => <></>;
export const useSetup: typeof Web.useSetup = () => 'setup';

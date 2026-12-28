// The terminal draws none of it: its Feed page opens in the browser (pages/feed/view.term.tsx), so a line here would lead nowhere.
import type * as Web from './InFeed';

export const InFeedLine: typeof Web.InFeedLine = () => null;
export const InFeedRow: typeof Web.InFeedRow = () => null;
export const FeedTab: typeof Web.FeedTab = () => null;
export const FeedSide: typeof Web.FeedSide = () => null;
export const FeedToggle: typeof Web.FeedToggle = () => null;
export const useFeedTab: typeof Web.useFeedTab = () => null;
export const useFeedBeside: typeof Web.useFeedBeside = () => false;
export const useFeedSide: typeof Web.useFeedSide = () => [false, () => {}];
export const focusFeed: typeof Web.focusFeed = () => {};

// The terminal draws none of it: its Feed page opens in the browser (pages/feed/view.term.tsx), so a line here would lead nowhere.
import type * as Web from './InFeed';

export const InFeedLine: typeof Web.InFeedLine = () => null;
export const InFeedRow: typeof Web.InFeedRow = () => null;
export const FeedToggle: typeof Web.FeedToggle = () => <></>;
export const FeedPanel: typeof Web.FeedPanel = () => <></>;
export const useFeedBeside: typeof Web.useFeedBeside = () => false;
export const focusFeed: typeof Web.focusFeed = () => undefined;

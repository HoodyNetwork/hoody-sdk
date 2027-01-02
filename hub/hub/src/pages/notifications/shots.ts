// Named screenshot states of the notifications page (`bun run hub:shots --page notifications`).
import type { Shots } from '@app/shots.types';

export default [
  { name: 'many', waitForText: 'Computer atlas stopped', extra: ['1350-light', '1350-dark', '390-dark'] },
  {
    name: 'detail',
    path: '?sel=4e0000000000000000000000',
    // The row and the inspector both hold the title; below 846 px of the page's own width only the inspector shows
    // (the list behind it is hidden), so the wait is for the title where it is in sight.
    act: [{ waitFor: 'Computer atlas stopped' }],
  },
  {
    name: 'formatted',
    // The announcement: **bold** and a bare https link in the message (the notice-text rule).
    path: '?sel=4e0007000000000000000000',
    act: [{ waitFor: 'Hoody news: harbor' }],
  },
  // The platform's own notices (state `feed`; the ids are fixtures.ts FEED): the feed, a notice that needs the person,
  // the fold of token notices opened on its newest one, and news from Hoody with its link.
  { name: 'bot-reports', state: 'bot-reports', waitForText: 'New from your Bots', extra: ['1350-light', '390-dark'] },
  { name: 'feed', state: 'feed', waitForText: 'Computer failed', extra: ['390-dark'] },
  { name: 'feed-notice', state: 'feed', path: '?sel=5e0000000000000000000000', act: [{ waitFor: 'Computer failed' }] },
  { name: 'feed-security', state: 'feed', path: '?sel=5e0003000000000000000000', act: [{ waitFor: 'Newest of 3 alike' }] },
  // "Show each one" pressed: beside the list the meta row says so and offers the way back; where the notice covers the
  // list it closes, and the three rows are what shows.
  { name: 'feed-security-each', state: 'feed', path: '?sel=5e0003000000000000000000', act: [{ waitFor: 'Newest of 3 alike' }, { click: 'Show each one' }] },
  { name: 'feed-news', state: 'feed', path: '?sel=5e0002000000000000000000', act: [{ waitFor: 'Hoody SDK and CLI 1.0.2' }] },
  // What an Inbox can hold (ids are fixtures.ts HOLDS): one notice alone, sixty, very long names, everything read, several that wait.
  { name: 'one', state: 'one', waitForText: 'API token created', extra: ['1350-light', '390-dark'] },
  { name: 'one-open', state: 'one', path: '?sel=5e0500000000000000000000', act: [{ waitFor: 'deploy-from-ci' }] },
  { name: 'sixty', state: 'sixty', waitForText: 'API token created', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'long-names', state: 'long-names', waitForText: 'API token created', extra: ['1350-light', '390-dark'] },
  { name: 'long-names-open', state: 'long-names', path: '?sel=5e05c1000000000000000000', act: [{ waitFor: 'API token created' }], extra: ['1350-light', '390-dark'] },
  { name: 'all-read', state: 'all-read', waitForText: 'Password changed', extra: ['1350-light', '1350-dark'] },
  { name: 'many-wait', state: 'many-wait', waitForText: 'renewal needs attention', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'many-wait-open', state: 'many-wait', path: '?sel=5e0645000000000000000000', act: [{ waitFor: 'API token created' }], extra: ['1350-light', '1350-dark'] },
  { name: 'needs-only', state: 'needsOnly', waitForText: 'Computer atlas stopped' },
  // Only the read notices (the filter "Read"; an old link to the Archive opens the same).
  { name: 'feed-read', state: 'feed', path: '?box=archive', waitForText: 'Password changed' },
  // A notice for every account that the platform marked an error: its level, and the one address in its text that the
  // Hub may open (the id is fixtures.ts INCIDENT).
  { name: 'feed-incident', state: 'incident', path: '?sel=5e0200000000000000000000', act: [{ waitFor: 'Network incident in Frankfurt' }] },
  // Hoody's campaign notices (state `campaign`; ids fixtures.ts CAMPAIGN): the list with its lead buttons; the notice
  // with a picture (its dark variant in the dark theme), linked X and Telegram addresses and two buttons, also in
  // Arabic; a picture with no dark variant; a picture that does not load (its words show).
  { name: 'campaign', state: 'campaign', waitForText: 'Follow @Hoody_AI', extra: ['390-dark'] },
  { name: 'campaign-detail', state: 'campaign', path: '?sel=5e0400000000000000000000', act: [{ waitFor: 'Join us on Telegram' }], extra: ['390-dark', '1350-dark'] },
  { name: 'campaign-detail-ar', state: 'campaign', lang: 'ar', path: '?sel=5e0400000000000000000000', act: [{ waitFor: 'Join us on Telegram' }] },
  { name: 'campaign-no-dark', state: 'campaign', path: '?sel=5e0401000000000000000000', act: [{ waitFor: 'Hoody on GitHub' }], extra: ['390-dark'] },
  { name: 'campaign-picture-words', state: 'campaign', path: '?sel=5e0402000000000000000000', act: [{ waitFor: 'Picture: ' }] },
  {
    name: 'needs-a-look',
    path: '?look=1',
    waitForText: 'Computer atlas stopped',
  },
  { name: 'empty', state: 'empty', waitForText: 'No notifications yet' },
  { name: 'caught-up', state: 'caught-up', path: '?box=unread', waitForText: 'all caught up' },
  { name: 'capped', state: 'capped', waitForText: 'newest shown' },
  { name: 'loading', state: 'loading' },
  { name: 'error', state: 'error' },
  {
    name: 'ack-unconfirmed',
    state: 'ack-lost',
    path: '?sel=4e0000000000000000000000',
    // Text only the inspector shows: below 846 px of the page's own width the list behind it is hidden and holds the title too.
    waitForText: 'Read · not confirmed',
  },
  {
    name: 'ack-error',
    state: 'ack-failed',
    path: '?sel=4e0000000000000000000000',
    waitForText: 'Not marked read',
  },
  { name: 'notices', path: '/notices', waitForText: 'Outgoing spam reported' },
  {
    name: 'notice-detail',
    path: '/notices?sel=ab0000000000000000000000',
    waitForText: 'Resolving this notice does not lift it.',
  },
  { name: 'notice-resolved', path: '/notices?sel=ab0002000000000000000000', waitForText: 'No more replies' },
  { name: 'notices-empty', path: '/notices', state: 'notices-empty', waitForText: 'No notices about your servers' },
  { name: 'notices-loading', path: '/notices', state: 'notices-loading' },
  { name: 'notices-error', path: '/notices', state: 'notices-error' },
  {
    name: 'notice-reply-unknown',
    path: '/notices?sel=ab0001000000000000000000',
    state: 'notice-reply-unknown',
    // The notice opens to the thread before filling and submitting the held reply.
    waitForText: 'Port scanning reported',
    act: [{ fill: 'Your reply', text: 'Removed the script and rotated the keys.' }, { click: 'Send reply' }],
  },
  { name: 'learn', path: '/learn', waitForText: 'Hoody writes a notice' },
  {
    name: 'learn-browser-ask',
    path: '/learn#browser',
    scrolled: true, // a deep link to the Browser alerts section: it opens scrolled on purpose
    state: 'browser-ask',
    waitForText: 'Turn on browser alerts',
  },
  {
    name: 'learn-browser-on',
    path: '/learn#browser',
    scrolled: true, // a deep link to the Browser alerts section: it opens scrolled on purpose
    state: 'browser-on',
    waitForText: 'Send a test alert',
  },
  {
    name: 'learn-browser-off',
    path: '/learn#browser',
    scrolled: true, // a deep link to the Browser alerts section: it opens scrolled on purpose
    state: 'browser-off',
    waitForText: 'Turn on',
  },
  {
    name: 'learn-browser-blocked',
    path: '/learn#browser',
    scrolled: true, // a deep link to the Browser alerts section: it opens scrolled on purpose
    state: 'browser-blocked',
    waitForText: 'Blocked in this browser',
  },
  {
    name: 'learn-browser-broken',
    path: '/learn#browser',
    scrolled: true, // a deep link to the Browser alerts section: it opens scrolled on purpose
    state: 'browser-broken',
    // The broken state's own status (it offers no test alert; those words were only in a closed FAQ answer).
    waitForText: 'This browser cannot show them',
  },
  {
    name: 'learn-browser-ios',
    path: '/learn#browser',
    scrolled: true, // a deep link to the Browser alerts section: it opens scrolled on purpose
    state: 'browser-ios',
    waitForText: 'a browser tab cannot show alerts',
  },
  {
    name: 'learn-browser-insecure',
    path: '/learn#browser',
    scrolled: true, // a deep link to the Browser alerts section: it opens scrolled on purpose
    state: 'browser-insecure',
    waitForText: 'allow alerts only on secure',
  },
] satisfies Shots;

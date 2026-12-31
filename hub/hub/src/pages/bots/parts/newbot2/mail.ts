// New Bot opened from Email ("Let a Bot sort it"): the address names the mailbox (links.newBot `for`), the words are this window's own.
// What the address says goes into what the Bot is told to do, so only a plain email address is taken from it: a link that carries
// anything else opens an ordinary New Bot.
const ADDRESS = /^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

export const mailboxOf = (what: string | undefined, mailbox: string | undefined): string | null =>
  (what === 'email' && mailbox !== undefined && mailbox.length <= 254 && ADDRESS.test(mailbox) ? mailbox : null);

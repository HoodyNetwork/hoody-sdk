// Row windows take the script from sel. A second selection (test, version or public link)
// must name exactly one member of the current read. No request data goes in the address.
import type { useSearchParam } from '@kit';

export type WindowRoute = ReturnType<typeof useSearchParam>;

export function windowMember<T>(items: readonly T[], key: (item: T) => string, suffix: string) {
  if (!suffix) return undefined;
  const matches = items.filter((item) => key(item).slice(-12) === suffix);
  return matches.length === 1 ? matches[0] : undefined;
}

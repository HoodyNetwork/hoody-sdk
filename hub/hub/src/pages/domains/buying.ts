// Whether a domain can be bought here, for the menu's row (shell/AreasWeb.tsx), and the lowest price one is sold for: from the catalogue
// the page itself reads, the lowest first year of all endings on sale, a running discount counted.
import { useNow } from '@kit/useNow';
import { useLimits, useTlds } from './data';
import { cents, firstYearCents, liveOffers, rankByFirstYear } from './logic';
import { moneyHere } from './parts/money';

/** Buying is switched on, by the API's own answer, and this Hub may charge. Not known yet, or no: nothing may say "Buy". */
export const useBuyable = (): boolean => useLimits().data?.purchase === true && moneyHere();

/** `firstOnly`: every year after it costs more, or what it costs is not known. Null: no price is known (yet). */
function useLowestPrice(): { price: string; firstOnly: boolean } | null {
  const { data } = useTlds();
  // A discount that ends while the menu stands open is not offered any longer.
  const now = useNow(!!data?.some((r) => r.discount), 60_000);
  const offers = liveOffers(data, now);
  const [ending] = rankByFirstYear(offers);
  const offer = offers.find((r) => r.registerCents !== null && r.tld.toLowerCase() === ending);
  const first = offer ? firstYearCents(offer) : null;
  const price = cents(first);
  if (!offer || first === null || price === null) return null;
  return { price, firstOnly: offer.renewCents === null || offer.renewCents > first };
}

/** What the menu says: null while nothing can be bought here, else the price, or '' where none is known. */
export function useBuying(): { price: string; firstOnly: boolean } | null {
  const buyable = useBuyable();
  const low = useLowestPrice();
  return buyable ? low ?? { price: '', firstOnly: false } : null;
}

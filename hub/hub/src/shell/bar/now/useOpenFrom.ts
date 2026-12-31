// Whether a window of the bar is open. An address can open it (`?win=now`, `?win=bell`); from then on only the person opens and closes
// it, and closing it changes no address: a link pressed in the window must not race with one.
import { useEffect, useState } from 'react';

export function useOpenFrom(asked: boolean): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(asked);
  useEffect(() => { if (asked) setOpen(true); }, [asked]);
  return [open, setOpen];
}

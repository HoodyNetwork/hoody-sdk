// `?view=card&theme=dark`: the one card in light or dark, whatever the Hub itself is set to, for as long as the card is shown.
// It sets the attribute the shell sets (kit/tokens.css reads it) and gives back what was there; it saves nothing.
import { useLayoutEffect } from 'react';

const ATTRIBUTE = 'data-hx-theme';

export function useTheme(theme: string | undefined): void {
  const wanted = theme === 'light' || theme === 'dark' ? theme : null;
  useLayoutEffect(() => {
    if (wanted === null) return undefined;
    const root = document.documentElement;
    const was = root.getAttribute(ATTRIBUTE);
    root.setAttribute(ATTRIBUTE, wanted);
    return () => {
      if (was === null) root.removeAttribute(ATTRIBUTE);
      else root.setAttribute(ATTRIBUTE, was);
    };
  }, [wanted]);
}

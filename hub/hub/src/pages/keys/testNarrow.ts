// Test-only: a narrow window, where the three views of Keys stand as tabs in the page (wide, the menu lists them). jsdom
// has no layout: the page region and its width are given (kit/media.ts useContentNarrow).
import { vi } from 'vitest';

/** Makes the page region 390 px wide until the returned function is called. */
export function narrowWindow(): () => void {
  const region = document.createElement('div');
  region.id = 'hub-main';
  document.body.append(region);
  const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390);
  return () => {
    width.mockRestore();
    region.remove();
  };
}

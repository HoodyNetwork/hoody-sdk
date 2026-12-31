// The number on "To-dos" in the menu of AI & Bots: what waits there for the person's yes or answer. The shell loads it only while
// that menu is drawn (shell/AreasMenu.tsx).
import type { NavCount } from '@kit';
import { useTodosWaiting } from '../auto/todos/data';

export default function useTodoCount(): NavCount | null {
  const total = useTodosWaiting();
  // Number(): the count is data, never words.
  return total === undefined ? null : { total: Number(total) };
}

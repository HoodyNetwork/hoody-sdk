/** The computer an address of its page names (core computerHref), for a part that is handed the address only: ComputerLink's `handle`. */
export const computerSelOf = (href: string | undefined): { handle?: string } => {
  const handle = new URLSearchParams(href?.split('?')[1]).get('sel');
  return handle ? { handle } : {};
};

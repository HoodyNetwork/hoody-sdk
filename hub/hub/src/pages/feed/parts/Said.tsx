/** Words as the agent or the person wrote them, in whatever language: on a page that reads from right to left "22 this month"
 *  and "Refills?" keep their order, and the line stays on the page's own side. The span is for a parent that cuts after
 *  some lines: it makes a block of its child, and a <bdi> that is a block would go over to the other side. */
export const Said = ({ children }: { children: string }) => <span><bdi>{children}</bdi></span>;

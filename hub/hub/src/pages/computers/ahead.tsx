// What the Computers page reads first, while the person still points at its link or starts the press (shell/ahead.tsx): the same reads
// as the page's own, under the same keys. The page joins those still under way, and does not ask again for an answer of the last 5 s
// (data.ts staleTime). Once the list is known nothing is sent: the page then shows it at once, and this part is made anew for every link
// to a computer that is pointed at. Nor with more computers than one page of the list holds (measured with 571): the answers then come
// together with the page's first drawing, make that one block longer, and the page stands still later.
import { useShellData } from '@kit';
import { useState } from 'react';
import { useComputers, useComputersKnown, useProjects, useServers, useSubscriptions } from './data';

export function ComputersAhead() {
  const known = useComputersKnown();
  const { computersMore: many } = useShellData();
  // As it was at the start: an answer that arrives does not end the reads still under way.
  const [asks] = useState(!known && !many);
  return asks ? <Reads /> : null;
}

function Reads() {
  useComputers();
  useProjects();
  useServers();
  useSubscriptions();
  return null;
}

// Codes in the terminal: a section of the wallet with the same words as the web's page (Codes.tsx). An API that knows no
// codes has none to show, and the section is left out.
import { Button, ErrorState, Skeleton, useGo, useStrings } from '@kit';
import { Box, Text, padCells, widestCells } from '@term/prim';
import { usePlanCodes, usePlans, plansChanged } from '../data';
import { links } from '../links';
import { Section } from '../parts/Bits';
import { CodeField } from '../parts/CodeField';
import type { PlanCode, RawPlan } from '../types';
import type * as Web from './Codes';
import { became, codesKnown, sorted, useReadyWords } from './lowers';
import strings from './strings.en.json';

function Ready({ codes, plans }: { codes: readonly PlanCode[]; plans: readonly RawPlan[] | undefined }) {
  const words = useReadyWords(plans);
  return <>{codes.map((c) => <Text key={c.code} bold>{words(c.code)}</Text>)}</>;
}

export const Codes: typeof Web.Codes = ({ t, banned }) => {
  const w = useStrings(strings);
  const plans = usePlans();
  const sold = plans.data as readonly RawPlan[] | undefined;
  const known = codesKnown(sold);
  const read = usePlanCodes(known);
  const go = useGo();
  if (!known) return <></>;
  const codes = sorted(read.data);
  const ready = banned ? [] : codes.filter((c) => c.state === 'usable');
  const works = ready.length > 0;
  const cells = widestCells(codes.map((c) => c.code));
  return (
    <Section id="codes" title={w('title')}>
      <Box dir="column" gap={1} shrink={0}>
        {read.isPending ? <Skeleton variant="text" rows={2} />
          : !read.data ? <ErrorState size="sm" title={w('failed')} error={read.error} onRetry={() => void read.refetch()} retrying={read.isFetching} />
            : (
              <>
                <Box dir="column" shrink={0}>
                  {works ? <Ready codes={ready} plans={sold} /> : <Text bold>{w('none')}</Text>}
                  <Text colour="muted">{w(works ? 'keeps' : 'noneWhy')}</Text>
                </Box>
                {codes.length > 0 && (
                  <Box dir="column" shrink={0}>
                    {codes.map((c) => (
                      <Box key={c.code} dir="row" gapX={2} shrink={0} minWidth={0}>
                        <Text shrink={0} colour={c.state === 'usable' ? undefined : 'muted'}>{padCells(c.code, cells)}</Text>
                        <Text truncate>{became(w, c)}</Text>
                      </Box>
                    ))}
                  </Box>
                )}
                <Box dir="row" shrink={0}><Button size="sm" onPress={() => go(links.plans)}>{w('plans')}</Button></Box>
              </>
            )}
        {!banned && <CodeField t={t} onUsable={plansChanged} />}
      </Box>
    </Section>
  );
};

// How hard a review model thinks, right under its row in the agent's automatic review: the kit's one list of levels, only those the
// model takes. Automatic is the agent's own pick, whose levels nobody knows here, so it has no row unless a level is held that can then
// be taken away. Not there on an agent that does not know the setting (capability review_effort): it would skip it without a word.
import { coreSource, providers, type agent, type Target } from '@core';
import { ThinkLevelRow, type ThinkLevelRowProps } from '@kit';
import { effective, type MemberRead, type ReviewMember } from './autoReview';
import { isLevel, useModelLevels } from './modelLevels';

export type LevelMember = Extract<ReviewMember, 'reviewer_effort' | 'verifier_effort'>;

const source = coreSource('ai-review-level', {
  reads: {
    known: { route: providers.providerRoutes.version, input: (target?: Target) => (target ? { target } : {}), select: (raw: unknown) => providers.cap(providers.parseVersion(raw), 'review_effort') },
  },
});

export interface ReviewThinkProps extends Pick<ThinkLevelRowProps, 'of' | 'ended' | 'isDisabled'> {
  member: LevelMember;
  /** The level as the agent's file holds it. */
  read: MemberRead;
  /** The model it is for ('' = Automatic), and the computer that lists its levels. */
  spec: string;
  target: Target;
  onPick: (member: LevelMember, level: agent.Effort | '') => void;
}

export function ReviewThink({ member, read, spec, target, of, ended, isDisabled, onPick }: ReviewThinkProps) {
  const known = source.useQuery<boolean, Target | undefined>('known', target);
  const own = useModelLevels(target, spec);
  const held = String(effective(read, member));
  if (known.data !== true) return null;
  return <ThinkLevelRow of={of} ended={ended} isDisabled={isDisabled} levels={own ?? []} value={isLevel(held) ? held : ''} onPick={(to) => { if (isLevel(to)) onPick(member, to); }} />;
}

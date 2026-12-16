import type { ReactNode } from 'react';
import { Button, CutFrame, Disclosure, Icon, Link, Popover, RowNote, Tag, TextButton, Tooltip, useContainerNarrow, useStrings } from '@kit';
import { handleOf } from '../../logic';
import { links } from '../../links';
import strings from '../../strings.en.json';
import type { Computer, Project, Realm } from '../../types';
import { OutsideTag, RealmChips, StatePill } from '../Bits';
import { Line } from '../PartBits';
import { MachineMark } from '../MachineMark';
import type { PermsTab } from '../ProjectPerms';
import s from './projects.module.css';

export function ProjectGuide() {
  const t = useStrings(strings);
  const narrow = useContainerNarrow(760);
  const points = [
    { icon: 'computer', title: t('proj.group'), body: t('proj.groupBody') },
    { icon: 'realm', title: t('proj.realm'), body: t('proj.realmBody') },
    { icon: 'share', title: t('proj.share'), body: t('proj.shareBody') },
  ] as const;
  const steps = (
    <div className={s.guide} role="group" aria-label={t('proj.guide')}>
      {points.map(({ icon, title, body }) => (
        <div className={s.point} key={icon}>
          <Icon name={icon} />
          <div className={s.explanation}>
            <Line>{title}</Line>
            <RowNote>{body}</RowNote>
          </div>
        </div>
      ))}
    </div>
  );
  return narrow ? <Disclosure title={t('proj.guide')} description={t('proj.intro')}>{steps}</Disclosure> : steps;
}

type IdentityProps = {
  project: Project;
  shared: boolean;
  onOpen: () => void;
  context?: ReactNode;
};

export function ProjectIdentity({ project, shared, onOpen, context }: IdentityProps) {
  const t = useStrings(strings);
  const firstTip = t(shared ? 'proj.sharedFirst' : 'proj.firstTip');
  return (
    <span className={s.identity}>
      <MachineMark item={project} large={!!context} />
      <span className={s.details}>
        <span className={s.nameLine}>
          <TextButton literal aria-label={t('proj.open', { name: project.name })} onPress={onOpen} className={s.name}>
            <strong className={s.projectName} dir="auto">{project.name}</strong>
            <Icon name="chevron-right" size="sm" tone="muted" />
          </TextButton>
          {project.is_default && (
            <Tooltip content={firstTip}>
              <Popover label={t('proj.default')} placement="bottom start" width="sm"
                trigger={<TextButton className={s.first}><Tag>{t('proj.default')}</Tag></TextButton>}>
                <div data-row-actions=""><Line>{firstTip}</Line></div>
              </Popover>
            </Tooltip>
          )}
          {project.outside && <OutsideTag />}
          {shared && <Tag>{t('pp.shared')}</Tag>}
        </span>
        {context}
      </span>
    </span>
  );
}

const computerList = (p: Project) => `${links.list}?project=${encodeURIComponent(handleOf(p))}`;
const LIMIT = 3;

export function ComputerCount({ project, count }: { project: Project; count: number }) {
  const t = useStrings(strings);
  const label = t('count.computers', { count });
  return count > 0 ? <Link variant="nav" href={computerList(project)}>{label} {t('nav.more')}</Link> : label;
}

export function ProjectCard({ project, shared, realms, machines, people, rules, menu, onOpen, onAdd }: {
  project: Project;
  shared: boolean;
  realms: Realm[] | undefined;
  machines: readonly Computer[] | undefined;
  people: ReactNode;
  rules: ReactNode;
  menu: ReactNode;
  onOpen: (tab: PermsTab) => void;
  onAdd?: () => void;
}) {
  const t = useStrings(strings);
  const add = onAdd && (
    <Button size="sm" variant="secondary" chipIcon="plus" aria-label={t('proj.addTo', { name: project.name })} onPress={onAdd}>
      {t('proj.add')}
    </Button>
  );
  return (
    <CutFrame as="article" aria-label={project.name} className={s.card} innerClassName={s.face}>
      <div className={s.cardHeadBand}>
        <ProjectIdentity project={project} shared={shared} onOpen={() => onOpen('overview')}
          context={<RealmChips plain ids={project.realm_ids ?? []} realms={realms} />} />
        {menu}
      </div>
      {machines?.length ? (
        <div className={s.machines}>
          <div className={s.summary}>
            <ComputerCount project={project} count={machines.length} />
            {add}
          </div>
          {machines.slice(0, LIMIT).map((c) => (
            <div className={s.machine} key={c.id}>
              <Link variant="nav" className={s.computer} href={links.item(handleOf(c))}>
                <Icon name="computer" size="sm" tone="muted" /><bdi>{c.name}</bdi>
              </Link>
              <StatePill status={c.status} plain />
            </div>
          ))}
          {machines.length > LIMIT && (
            <Link variant="nav" className={s.more} href={computerList(project)}>{t('proj.more', { count: machines.length - LIMIT })}</Link>
          )}
        </div>
      ) : (
        <div className={s.empty}>
          <Icon name="computer" size="lg" />
          <RowNote>{t(machines ? 'proj.emptyHere' : 'state.loading')}</RowNote>
          {machines && add}
        </div>
      )}
      <div className={s.access}>
        <TextButton literal className={s.shortcut} onPress={() => onOpen('people')}>
          <span className={s.fact}>
            <RowNote>{t('pp.tab.people')}</RowNote>
            {people}
          </span>
          <Icon name="chevron-right" size="sm" tone="muted" />
        </TextButton>
        <TextButton literal className={s.shortcut} onPress={() => onOpen('rules')}>
          <span className={s.fact}>
            <RowNote>{t('proj.programs')}</RowNote>
            {rules}
          </span>
          <Icon name="chevron-right" size="sm" tone="muted" />
        </TextButton>
      </div>
    </CutFrame>
  );
}

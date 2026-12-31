// A project in front of its computers: its colour and name (its own window), its realm, who is in it and which rules it has.
import { ActionMenu, ComputerMark, Icon, Tag, TextButton, useStrings, type MenuEntry } from '@kit';
import type { ReactNode } from 'react';
import page from '../../../strings.en.json';
import type { Project, Realm } from '../../../types';
import { OutsideTag, RealmChips } from '../../Bits';
import strings from './strings.en.json';
import s from './all.module.css';

export function ProjectPlate({ project, shared, realms, people, rules, menu, onOpen }: {
  project: Project;
  shared: boolean;
  realms: Realm[] | undefined;
  people: ReactNode;
  rules: ReactNode;
  menu: MenuEntry[];
  onOpen: (tab: 'overview' | 'people' | 'rules') => void;
}) {
  const t = useStrings(strings);
  const tp = useStrings(page);
  return (
    <>
      <div className={s.plateHead}>
        <h2 className={s.title}><TextButton literal look="name" onPress={() => onOpen('overview')}><ComputerMark color={project.color} plain /><bdi>{project.name}</bdi><Icon name="chevron-right" size="sm" /></TextButton></h2>
        <ActionMenu plain size="sm" items={menu} label={t('project.menu', { name: project.name })} about={{ name: project.name, sign: 'projects' }} />
      </div>
      <span className={s.realm}><RealmChips plain ids={project.realm_ids ?? []} realms={realms} />{project.is_default ? <Tag>{tp('proj.default')}</Tag> : null}{shared ? <Tag>{tp('pp.shared')}</Tag> : null}{project.outside ? <OutsideTag /> : null}</span>
      <dl className={s.facts}>
        <div><dt>{t('project.people')}</dt><dd><TextButton literal look="name" onPress={() => onOpen('people')}>{people}</TextButton></dd></div>
        <div><dt>{t('project.rules')}</dt><dd><TextButton literal look="name" onPress={() => onOpen('rules')}>{rules}</TextButton></dd></div>
      </dl>
    </>
  );
}

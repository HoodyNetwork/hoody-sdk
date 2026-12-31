// The login the Hub uses for this computer's programs (core/computer-login.ts), as one row of the place Access (in the
// terminal of the Overview): the one place to change or forget it, and the way back to the form after "Not now". No row while the computer asks for none.
import { changeLogin, forgetLogin, loginShown, loginWanted, openLogin, useLoginRev } from '@core';
import { Icon, Row, TextButton, useStrings } from '@kit';
import type { ReactNode } from 'react';
import { subjectOf, targetOf } from '../data';
import type { Computer } from '../types';
import { FactRow, RowActions } from './TabRows';
import strings from './LoginRow.strings.en.json';

/** Whether there is anything to say: a login is kept for this computer, or its programs ask for one. */
export function useHasLogin(computer: Computer): boolean {
  useLoginRev();
  const subject = subjectOf(computer);
  return !!subject.server && !!(loginWanted(computer.id) || loginShown(targetOf(subject)));
}

/** `lead`: another sign at the row's start, where the rows around it have drawn ones. */
export function LoginRow({ computer, lead }: { computer: Computer; lead?: ReactNode }) {
  const t = useStrings(strings);
  useLoginRev();
  const subject = subjectOf(computer);
  // A computer whose server is not known has no address, so no login either (targetOf throws).
  if (!subject.server) return null;
  const target = targetOf(subject);
  const wanted = loginWanted(computer.id);
  const kept = loginShown(target);
  if (!wanted && !kept) return null;
  // Both at once: the login opens some of its programs and another one asks for its own.
  return (
    <FactRow
      lead={lead ?? <Icon name="key" />}
      name={t('login.name')}
      end={
        <RowActions label={t('login.name')}>
          <Row gap={4}>
            {wanted ? <TextButton onPress={() => openLogin(wanted)}>{t('login.signIn')}</TextButton> : null}
            {kept ? <TextButton onPress={() => changeLogin(target)}>{t('login.change')}</TextButton> : null}
            {kept ? <TextButton onPress={() => forgetLogin(target)}>{t('login.forget')}</TextButton> : null}
          </Row>
        </RowActions>
      }
    >
      {wanted || !kept ? t('login.wanted') : t(kept.scope === 'project' ? (kept.remembered ? 'login.project' : 'login.projectPage') : kept.remembered ? 'login.own' : 'login.ownPage', { user: kept.user })}
    </FactRow>
  );
}

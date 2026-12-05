import type { Translate } from '../marketplace/types';
import type { ActivityHistoryPerson } from '../../utils/activityHistory.types';

/** Name, email and @username of a person, in that order, leaving out what is missing. */
export function personLines(person: ActivityHistoryPerson | null | undefined): string[] {
  if (!person) return [];
  return [person.name, person.email, person.username ? `@${person.username}` : null].filter(
    (line): line is string => Boolean(line)
  );
}

/** One line to tell people apart in a list. */
export function personLine(person: ActivityHistoryPerson | null | undefined): string {
  return personLines(person).join(' · ');
}

/** The roles somebody acted with, as the app names them elsewhere. */
export function rolesLabel(t: Translate, roles: string[]): string {
  return roles.map((role) => t(`profile.roles.labels.${role}`, undefined, role)).join(', ');
}

/** Report statuses reuse the Clients tab names; grants and codes have their own. */
export function statusLabel(t: Translate, status: string): string {
  return t(
    `manage.report.history.status.${status}`,
    undefined,
    t(`manage.clients.status.${status}`, undefined, status)
  );
}

/** Audit actions have a dot, which the catalogs use as a separator. */
export function stepKey(action: string): string {
  return action.replace(/\./g, '_');
}

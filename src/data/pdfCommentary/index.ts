import type { SubjectId, UnitOfficialCommentary } from '../../types/curriculum';

export async function loadSubjectCommentary(
  subjectId: SubjectId,
): Promise<Record<string, UnitOfficialCommentary>> {
  switch (subjectId) {
    case 'info':
      return (await import('./info')).INFO_COMMENTARY;
    case 'ai-basics':
      return (await import('./ai-basics')).AI_BASICS_COMMENTARY;
    case 'data-science':
      return (await import('./data-science')).DATA_SCIENCE_COMMENTARY;
    case 'sw-life':
      return (await import('./sw-life')).SW_LIFE_COMMENTARY;
    case 'info-science':
      return (await import('./info-science')).INFO_SCIENCE_COMMENTARY;
    case 'computer-systems':
      return (await import('./computer-systems')).COMPUTER_SYSTEMS_COMMENTARY;
  }
}

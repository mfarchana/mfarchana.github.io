// "{years}" in the summary, About and key numbers stands for the full years worked since profile.careerStart.
// The admin page has its own copy of this rule for the CV.
export const PLACEHOLDER = '{years}';

/** Full years between a "YYYY-MM" month and today, or null when the month is missing. */
export function yearsSince(start, today = new Date()) {
  const match = /^(\d{4})-(\d{1,2})$/.exec((start ?? '').trim());
  if (!match) return null;
  const months = (today.getFullYear() - Number(match[1])) * 12 + today.getMonth() + 1 - Number(match[2]);
  return Math.max(0, Math.floor(months / 12));
}

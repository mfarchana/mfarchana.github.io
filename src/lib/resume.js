// The single content source for the site. The admin page edits and publishes the same file.
import data from '../../data/resume.json';
import { PLACEHOLDER, yearsSince } from './years.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const list = (value) => (Array.isArray(value) ? value : []);

const toProject = (job) => ({
  title: job.company,
  organization: joinParts(job.role, job.type),
  date: job.start,
  end: job.end,
  description: [job.summary, ...list(job.bullets)].filter(Boolean).join(' '),
  images: list(job.images),
  tech: list(job.tech),
});

const newestFirst = (a, b) => (b.date ?? '').localeCompare(a.date ?? '');

export const resume = {
  profile: { ...data.profile, socials: list(data.profile?.socials) },
  summary: (data.summary ?? '').replaceAll(PLACEHOLDER, String(yearsSince(data.profile?.careerStart) ?? PLACEHOLDER)),
  highlights: list(data.highlights),
  about: list(data.about),
  skills: list(data.skills).filter((group) => list(group.items).length > 0),
  // Some freelance work is shown as a project here. The CV reads the data file itself and keeps it as a role.
  experience: list(data.experience).filter((job) => !job.asProject),
  education: list(data.education),
  certifications: list(data.certifications),
  achievements: [...list(data.achievements).map((item) => ({ ...item, images: list(item.images) })), ...list(data.experience).filter((job) => job.asProject).map(toProject)].sort(newestFirst),
  languages: list(data.languages),
};

/** "2022-11" becomes "Nov 2022". A year alone, or any other text, is kept as written. */
export function formatDate(value) {
  const text = (value ?? '').trim();
  const match = /^(\d{4})-(\d{1,2})$/.exec(text);
  const month = match && MONTHS[Number(match[2]) - 1];
  return month ? `${month} ${match[1]}` : text;
}

export function formatRange(start, end, current = false) {
  const from = formatDate(start);
  const to = current ? 'Present' : formatDate(end);
  if (!from || !to || from === to) return from || to;
  return `${from} – ${to}`;
}

/**
 * Turns roles in a row at the same company into one entry with the whole period, so a promotion reads as one job.
 * The list is newest first: the entry takes its title from the latest role and keeps every role in `roles`.
 */
export function groupByCompany(jobs) {
  const groups = [];
  for (const job of jobs) {
    const last = groups.at(-1);
    if (last && job.company?.trim() && last[0].company?.trim() === job.company.trim()) last.push(job);
    else groups.push([job]);
  }
  return groups.map((roles) => ({
    ...roles[0],
    roles,
    start: roles.at(-1).start,
    featured: roles.some((role) => role.featured),
    tech: [...new Set(roles.flatMap((role) => list(role.tech)))],
    pictures: [...new Set(roles.flatMap((role) => list(role.images)))],
    imageCaption: roles.find((role) => role.imageCaption)?.imageCaption,
  }));
}

export function joinParts(...parts) {
  return parts.filter(Boolean).join(', ');
}

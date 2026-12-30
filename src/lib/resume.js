// The single content source for the site. The admin page edits and publishes the same file.
import data from '../../data/resume.json';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const list = (value) => (Array.isArray(value) ? value : []);

export const resume = {
  profile: { ...data.profile, socials: list(data.profile?.socials) },
  summary: data.summary ?? '',
  highlights: list(data.highlights),
  about: list(data.about),
  spotlight: { ...data.spotlight, points: list(data.spotlight?.points) },
  skills: list(data.skills).filter((group) => list(group.items).length > 0),
  experience: list(data.experience),
  education: list(data.education),
  certifications: list(data.certifications),
  achievements: list(data.achievements),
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

export const joinParts = (...parts) => parts.filter(Boolean).join(', ');

// Finds where each skill shows up in the rest of resume.json, so the page only claims what the data says.
import { formatDate, formatRange, joinParts } from './resume.js';

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** "Robotic Process Automation (RPA)" is also found as "RPA", and "XML integration" as "XML". */
function namesOf(skill) {
  const short = /\(([^)]+)\)/.exec(skill)?.[1];
  return [skill, skill.replace(/\s*\(.*\)/, ''), short, skill.replace(/ integration$/i, '')].filter(Boolean);
}

function mentions(text, skill) {
  const names = namesOf(skill).map(escape).join('|');
  return new RegExp(`(?<![\\w.])(${names})(?!\\w)`, 'i').test(text);
}

export function collectEvidence({ experience, achievements, certifications }) {
  const plain = (...parts) => parts.flat().filter(Boolean).join('\n').replace(/RESTful/g, 'REST');
  return [
    ...experience.map((job) => ({
      kind: 'Role',
      title: job.role,
      detail: joinParts(job.company, formatRange(job.start, job.end, job.current)),
      text: plain(job.tech, job.summary, job.bullets),
    })),
    ...achievements.map((project) => ({
      kind: 'Project',
      title: project.title,
      detail: joinParts(project.organization, formatRange(project.date, project.end)),
      text: plain(project.title, project.description, project.tech ?? []),
    })),
    ...certifications.map((certification) => ({
      kind: 'Certificate',
      title: certification.name,
      detail: joinParts(certification.issuer, formatDate(certification.date)),
      text: plain(certification.name),
    })),
  ];
}

/** Positions in the evidence list that mention the skill. */
export const findEvidence = (evidence, skill) =>
  evidence.flatMap((item, index) => (mentions(item.text, skill) ? [index] : []));

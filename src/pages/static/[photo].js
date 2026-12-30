// Serves the profile photo at the same path it has in resume.json, for the CV in the admin page.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import resume from '../../../data/resume.json';

export function getStaticPaths() {
  const file = resume.profile.photo?.replace(/^\/*static\//, '');
  return file && existsSync(`static/${file}`) ? [{ params: { photo: file } }] : [];
}

export const GET = async ({ params }) => new Response(await readFile(`static/${params.photo}`));

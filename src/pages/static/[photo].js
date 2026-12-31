// Serves the pictures named in resume.json at the same path they have there, for the admin page and its CV.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import raw from '../../../data/resume.json?raw';

export function getStaticPaths() {
  const names = [...raw.matchAll(/"\/*static\/([^"/\\]+)"/g)].map((match) => match[1]);
  return [...new Set(names)].filter((name) => existsSync(`static/${name}`)).map((photo) => ({ params: { photo } }));
}

export const GET = async ({ params }) => new Response(await readFile(`static/${params.photo}`));

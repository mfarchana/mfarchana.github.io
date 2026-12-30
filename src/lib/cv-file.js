/** Path of the generated CV inside the built site. Shared by the pages and scripts/build-cv.mjs. */
export function cvPath(name) {
  const slug = (name ?? '')
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
  return `cv/${slug || 'resume'}-CV.pdf`;
}

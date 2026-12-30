import { findImage } from './images.js';

// Wide logos are set lower and compact ones higher, so that they all look equally large.
const LOGO_AREA = 5200;
const MAX_HEIGHT = 52;

/** Properties for <Image>, or null when the organization has no logo in the data. */
export function logoOf(job, alt = '') {
  const image = findImage(job.logo);
  if (!image) return null;
  const ratio = image.width / image.height;
  const height = Math.min(MAX_HEIGHT, Math.round(Math.sqrt(LOGO_AREA / ratio)));
  const pixels = Math.min(image.height, height * 3);
  return { src: image, alt, height: pixels, width: Math.round(ratio * pixels), class: 'logo', style: `--logo-height: ${height}px` };
}

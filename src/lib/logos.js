import { findImage } from './images.js';

/**
 * Properties for <Image>, or null when the organization has no logo in the data.
 * Wide logos are set lower and compact ones higher, so that they all cover the same area and look equally large.
 */
export function logoOf(job, { alt = '', area = 5200, maxHeight = 52 } = {}) {
  const image = findImage(job.logo);
  if (!image) return null;
  const ratio = image.width / image.height;
  const height = Math.min(maxHeight, Math.round(Math.sqrt(area / ratio)));
  const pixels = Math.min(image.height, height * 3);
  return { src: image, alt, height: pixels, width: Math.round(ratio * pixels), class: 'logo', style: `--logo-height: ${height}px` };
}

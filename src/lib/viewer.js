import { getImage } from 'astro:assets';

/**
 * Attributes for a link to a large version of a picture. scripts/viewer.js opens it on top of the page;
 * without that script it opens in a new tab. Links with the same group can be browsed with Previous and Next.
 */
export async function viewerLink(image, { group, name, detail }) {
  const { src, attributes } = await getImage({ src: image, width: Math.min(image.width, 1600), format: 'webp' });
  return {
    href: src,
    target: '_blank',
    rel: 'noopener',
    'data-scan': group,
    'data-name': name,
    'data-detail': detail,
    'data-width': attributes.width,
    'data-height': attributes.height,
  };
}

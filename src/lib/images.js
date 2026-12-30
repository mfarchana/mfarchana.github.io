import { getImage } from 'astro:assets';

// Image paths in resume.json ("static/photo.jpg") point at files in the /static folder of this repo.
const files = import.meta.glob('/static/*.{png,jpg,jpeg,webp,avif}', { eager: true, import: 'default' });

/** Returns the image for a path, or null so that a typo in the data never breaks the build. */
export function findImage(path) {
  const cleanPath = (path ?? '').trim().replace(/^\/+/, '');
  if (!cleanPath) return null;
  const image = files[`/${cleanPath}`];
  if (!image) console.warn(`[images] "${cleanPath}" is in resume.json but not in the repository; skipping it.`);
  return image ?? null;
}

/** A tiny copy of a picture, from which the 3D scene builds its mosaic. */
export async function mosaicUrl(image) {
  if (!image) return undefined;
  const small = await getImage({ src: image, width: 160, format: 'webp', quality: 90 });
  return small.src;
}

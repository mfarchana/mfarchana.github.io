# mfarchana.github.io

Personal site of Mochamad Farchan Ardiatama, built with [Astro](https://astro.build).

- **Content** lives in `data/resume.json`. Edit it at [/admin/](https://mfarchana.github.io/admin/), which commits the file here.
- **Images** are added on the same admin page, which puts them in `static/`. The data refers to them as `static/file-name.jpg`.
- **Every push to `master`** rebuilds and deploys the homepage and the CV PDF (`.github/workflows/deploy.yml`).

## Run it locally

Needs Node 22.23.4 or newer, plus Chrome or Edge for the CV PDF.

```sh
npm install
npm run dev      # homepage with live reload (the CV PDF exists only after a build)
npm run build    # full site in dist/, including the CV PDF
npm run preview  # serve dist/
```

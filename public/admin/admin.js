'use strict';

/*
 * Portfolio admin.
 * Edits data/resume.json (profile, experience, skills, …), keeps a draft in this
 * browser, publishes the file and new pictures to GitHub, and generates an ATS-friendly CV.
 * All data is rendered with DOM text nodes, never as HTML.
 */
(() => {
  const DATA_URL = '../data/resume.json';

  const STORE = {
    draft: 'portfolioAdmin.draft',
    priv: 'portfolioAdmin.private',
    github: 'portfolioAdmin.github',
    published: 'portfolioAdmin.lastPublished',
    token: 'portfolioAdmin.token',
  };

  const GITHUB_DEFAULTS = {
    owner: 'mfarchana',
    repo: 'mfarchana.github.io',
    branch: 'master',
    path: 'data/resume.json',
  };

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DATE_PATTERN = '\\d{4}(-(0[1-9]|1[0-2]))?';
  const DATE_HINT = 'Use YYYY-MM, or the year alone.';
  const WEBSITE_ONLY = 'Used by the website only.';
  const IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/avif';
  const IMAGE_FOLDER = 'static';
  const IMAGE_PATH = /^\/*(static\/[^/\\]+\.(?:png|jpe?g|webp|avif))$/i;
  const LARGEST_SIDE = 2000; // pixels; larger pictures are made smaller before they are published

  // ---------- data schema ----------

  const PROFILE_FIELDS = [
    { key: 'name', label: 'Full name' },
    { key: 'headline', label: 'Headline', hint: 'Shown under your name on the CV.' },
    { key: 'careerStart', label: 'Professional work since', date: true, hint: 'For example 2022-11. Write {years} in the summary, About or key numbers to show the full years since then.' },
    { key: 'location', label: 'Location' },
    { key: 'email', label: 'Email', inputType: 'email' },
    { key: 'website', label: 'Website', inputType: 'url' },
    { key: 'linkedin', label: 'LinkedIn URL', inputType: 'url' },
    { key: 'github', label: 'GitHub URL', inputType: 'url' },
    { key: 'photo', label: 'Photo', type: 'image', hint: 'Used on the CV, and on the website if there is no About photo.' },
    { key: 'heroPhoto', label: 'Opening photo', type: 'image', hint: 'A cut-out of you with a transparent background (PNG). Leave it empty to show none.' },
    { key: 'heroBackground', label: 'Opening background', type: 'image', hint: 'The dark picture behind you at the top of the website.' },
    { key: 'aboutPhoto', label: 'About photo', type: 'image', hint: 'Leave it empty to use the normal photo.' },
    { key: 'aboutPhotoAlt', label: 'What the About photo shows', hint: 'Read aloud to visitors who cannot see it.' },
  ];

  const PICTURES = {
    key: 'images',
    label: 'Pictures',
    type: 'images',
    wide: true,
    hint: `${WEBSITE_ONLY} The first one is shown on the page. Visitors click it to see all of them large.`,
    // Data saved before there could be several pictures.
    legacy: (item) => [item.image, ...toArray(item.moreImages)],
  };

  const INCLUDE_IN_CV = { key: 'cv', label: 'Include in ATS CV', type: 'checkbox', fallback: true };

  const LISTS = {
    highlights: {
      noun: 'key number',
      fields: [
        { key: 'value', label: 'Number', hint: 'For example {years}+ years or 1,250 users. {years} counts up by itself.' },
        { key: 'label', label: 'What it measures' },
      ],
      title: (item) => item.value,
      sub: (item) => item.label,
    },
    socials: {
      noun: 'social link',
      fields: [
        { key: 'label', label: 'Label' },
        { key: 'url', label: 'URL', inputType: 'url' },
      ],
      title: (item) => item.label,
      sub: (item) => item.url,
    },
    skills: {
      noun: 'skill group',
      fields: [
        { key: 'category', label: 'Category' },
        INCLUDE_IN_CV,
        { key: 'items', label: 'Skills', type: 'tags', wide: true, hint: 'Separate skills with commas.' },
      ],
      title: (item) => item.category,
      sub: (item) => item.items.join(', '),
    },
    experience: {
      noun: 'experience',
      addAtTop: true,
      fields: [
        { key: 'role', label: 'Job title' },
        {
          key: 'company',
          label: 'Company',
          hint: 'Roles next to each other with the same company name are shown as one job on the website.',
        },
        { key: 'type', label: 'Employment type', hint: 'For example Full-time, Contract, Internship or Freelance.' },
        { key: 'location', label: 'Location' },
        { key: 'url', label: 'Company website', inputType: 'url', hint: 'Optional. Adds a link to the CV.' },
        { key: 'start', label: 'Start', date: true },
        { key: 'end', label: 'End', date: true },
        { key: 'current', label: 'I currently work here', type: 'checkbox' },
        INCLUDE_IN_CV,
        { key: 'featured', label: 'Show above "Earlier roles" on the website', type: 'checkbox' },
        { key: 'inLogoRow', label: 'Show in the moving row of logos', type: 'checkbox' },
        { key: 'asProject', label: 'Show under Projects instead of Experience', type: 'checkbox', hint: 'Website only. The CV keeps it under work experience.' },
        {
          key: 'summary',
          label: 'Short description',
          type: 'textarea',
          wide: true,
          hint: 'Optional. One or two sentences shown above the achievements.',
        },
        {
          key: 'bullets',
          label: 'Achievements',
          type: 'lines',
          wide: true,
          hint: 'One per line. Start with an action verb and add a number where you have one.',
        },
        { key: 'tech', label: 'Technologies', type: 'tags', wide: true, hint: `${WEBSITE_ONLY} Separate with commas.` },
        { key: 'logo', label: 'Logo', type: 'image', wide: true, hint: `${WEBSITE_ONLY} It is shown on a white background.` },
        { ...PICTURES, hint: `${WEBSITE_ONLY} Shown when the role is opened. Visitors click a picture to see it large.` },
        { key: 'imageCaption', label: 'Text below the pictures', wide: true, hint: `${WEBSITE_ONLY} Optional.` },
      ],
      // The website groups roles the same way, in src/lib/resume.js.
      group: (item) => (item.asProject ? '' : item.company.trim()),
      promote(item) {
        const next = { ...item, role: '', summary: '', bullets: [], tech: [], images: [], imageCaption: '' };
        const month = today().slice(0, 7);
        next.start = item.current ? month : item.end;
        next.end = '';
        if (item.current) {
          item.current = false;
          item.end = month;
        }
        return next;
      },
      title: (item) => item.role,
      sub: (item) => [item.company, formatRange(item.start, item.end, item.current)].filter(Boolean).join(' · '),
    },
    education: {
      noun: 'education',
      addAtTop: true,
      fields: [
        { key: 'degree', label: 'Degree' },
        { key: 'school', label: 'School' },
        { key: 'location', label: 'Location' },
        INCLUDE_IN_CV,
        { key: 'start', label: 'Start', date: true },
        { key: 'end', label: 'End or graduation', date: true },
        { key: 'details', label: 'Details', type: 'lines', wide: true, hint: 'One per line, for example honors or GPA.' },
      ],
      title: (item) => item.degree,
      sub: (item) => [item.school, formatRange(item.start, item.end, false)].filter(Boolean).join(' · '),
    },
    certifications: {
      noun: 'certification',
      addAtTop: true,
      fields: [
        { key: 'name', label: 'Certification name' },
        { key: 'issuer', label: 'Issuer' },
        { key: 'date', label: 'Date', date: true },
        INCLUDE_IN_CV,
        { key: 'url', label: 'Credential URL', inputType: 'url', wide: true },
        { key: 'image', label: 'Scan or photo of the certificate', type: 'image', wide: true, hint: `${WEBSITE_ONLY} Not needed with a credential URL.` },
      ],
      title: (item) => item.name,
      sub: (item) => [item.issuer, formatDate(item.date)].filter(Boolean).join(' · '),
    },
    achievements: {
      noun: 'project or achievement',
      addAtTop: true,
      fields: [
        { key: 'title', label: 'Title' },
        { key: 'organization', label: 'Organization' },
        { key: 'date', label: 'Date', date: true },
        INCLUDE_IN_CV,
        { key: 'description', label: 'Description', type: 'textarea', wide: true },
        PICTURES,
      ],
      title: (item) => item.title,
      sub: (item) => [item.organization, formatDate(item.date)].filter(Boolean).join(' · '),
    },
    languages: {
      noun: 'language',
      fields: [
        { key: 'name', label: 'Language' },
        INCLUDE_IN_CV,
        { key: 'level', label: 'Level', hint: 'For example Native, Professional working proficiency, or a test score.' },
      ],
      title: (item) => item.name,
      sub: (item) => item.level,
    },
  };

  const SECTIONS = [
    { id: 'profile', label: 'Profile' },
    { id: 'summary', label: 'Summary & about' },
    { id: 'skills', label: 'Skills', list: 'skills' },
    { id: 'experience', label: 'Experience', list: 'experience' },
    { id: 'education', label: 'Education', list: 'education' },
    { id: 'certifications', label: 'Certifications', list: 'certifications' },
    { id: 'achievements', label: 'Projects & achievements', list: 'achievements' },
    { id: 'languages', label: 'Languages', list: 'languages' },
    { id: 'cv', label: 'ATS CV', gap: true },
    { id: 'publish', label: 'Publish & backup' },
  ];

  const LIST_LEADS = {
    skills: 'Group your skills. Each group becomes one line of the Core Skills section.',
    experience:
      'Newest first. After a promotion, open your latest role and choose “Add promotion”: the website shows both roles as one job, the CV lists them separately. Untick “Include in ATS CV” to keep an entry on the website but leave it off the CV.',
    education: 'Degrees and formal education.',
    certifications: 'Add the issuer and year so recruiters can verify each one.',
    achievements: 'Side projects, competitions and awards.',
    languages: 'Spoken languages and your level in each.',
  };

  const state = {
    data: null,
    live: null, // serialized copy of the data file as served by the site
    loadError: false,
    priv: { phone: '' },
    github: { ...GITHUB_DEFAULTS },
    section: 'profile',
    focusItem: null,
  };

  const openItems = new WeakSet();
  const itemElements = new WeakMap();
  let fieldCounter = 0;
  let saveTimer = 0;

  // ---------- small helpers ----------

  const $ = (selector) => document.querySelector(selector);

  function h(tag, props, ...children) {
    const element = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === false || value === null || value === undefined) continue;
      if (key.startsWith('on')) {
        element.addEventListener(key.slice(2), value);
      } else if (key === 'class') {
        element.className = value;
      } else if (key in element) {
        element[key] = value;
      } else {
        element.setAttribute(key, value === true ? '' : value);
      }
    }
    element.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
    return element;
  }

  const storage = {
    read(area, key) {
      try {
        return area.getItem(key);
      } catch {
        return null;
      }
    },
    write(area, key, value) {
      try {
        area.setItem(key, value);
      } catch {
        // Storage can be unavailable (private mode, quota). The editor still works for this visit.
      }
    },
    remove(area, key) {
      try {
        area.removeItem(key);
      } catch {
        // Nothing to remove.
      }
    },
    readJson(key) {
      const raw = storage.read(localStorage, key);
      if (!raw) return null;
      try {
        return JSON.parse(raw);
      } catch {
        return null;
      }
    },
  };

  const toText = (value) => (typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value));
  const toArray = (value) => (Array.isArray(value) ? value : []);
  const toTextList = (value) =>
    toArray(value)
      .map((entry) => toText(entry).trim())
      .filter(Boolean);
  const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

  function formatDate(value) {
    const text = toText(value).trim();
    const match = /^(\d{4})(?:-(\d{1,2}))?$/.exec(text);
    if (!match) return text;
    const month = match[2] ? MONTHS[Number(match[2]) - 1] : '';
    return month ? `${month} ${match[1]}` : match[1];
  }

  function formatRange(start, end, current) {
    const from = formatDate(start);
    const to = current ? 'Present' : formatDate(end);
    if (!from) return to;
    if (!to || to === from) return from;
    return `${from} – ${to}`;
  }

  const bareUrl = (url) =>
    toText(url)
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .replace(/\/+$/, '');

  const today = () => new Date().toISOString().slice(0, 10);

  // ---------- pictures ----------

  /*
   * A new picture waits in this browser until it is published and the live site has it.
   * The data only holds its path, such as "static/office-1a2b3c4d.jpg". The end of the name comes
   * from the picture itself, so a new picture never replaces another one.
   */
  const uploads = new Map(); // path -> { blob, url }

  const cleanImagePath = (path) => IMAGE_PATH.exec(toText(path).trim())?.[1] ?? '';

  function imageUrl(path) {
    const clean = cleanImagePath(path);
    return clean && (uploads.get(clean)?.url ?? `../${clean}`);
  }

  /** Every picture named anywhere in the data. */
  function imagePathsIn(data) {
    const paths = new Set();
    JSON.stringify(data, (key, value) => {
      const path = typeof value === 'string' && cleanImagePath(value);
      if (path) paths.add(path);
      return value;
    });
    return paths;
  }

  const settled = (request) =>
    new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

  /** Runs one action on the pictures stored in this browser. localStorage would be too small for them. */
  async function withImageStore(mode, action) {
    const opening = indexedDB.open('portfolioAdmin', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('images');
    const database = await settled(opening);
    try {
      return await settled(action(database.transaction('images', mode).objectStore('images')));
    } finally {
      database.close();
    }
  }

  function keepUpload(path, blob) {
    if (!uploads.has(path)) uploads.set(path, { blob, url: URL.createObjectURL(blob) });
  }

  async function dropUpload(path) {
    const upload = uploads.get(path);
    if (upload) URL.revokeObjectURL(upload.url);
    uploads.delete(path);
    await withImageStore('readwrite', (store) => store.delete(path)).catch(() => {});
  }

  /** Brings back the pictures of the draft, and forgets the ones that are live or no longer used. */
  async function loadUploads() {
    let paths;
    try {
      paths = await withImageStore('readonly', (store) => store.getAllKeys());
    } catch {
      return; // no storage in this browser
    }
    const used = imagePathsIn(state.data);
    await Promise.all(
      paths.map(async (path) => {
        const isLive = await fetch(`../${path}`, { method: 'HEAD', cache: 'no-store' }).then((response) => response.ok, () => false);
        if (isLive || !used.has(path)) {
          await dropUpload(path);
          return;
        }
        const stored = await withImageStore('readonly', (store) => store.get(path)).catch(() => null);
        if (stored) keepUpload(path, new Blob([stored.bytes], { type: stored.type }));
      }),
    );
  }

  function hasTransparency(context, width, height) {
    const { data } = context.getImageData(0, 0, width, height);
    for (let offset = 3; offset < data.length; offset += 4) {
      if (data[offset] < 255) return true;
    }
    return false;
  }

  /** Redraws a picture at a sensible size. That also removes hidden details such as where a photo was taken. */
  async function shrinkImage(file) {
    const url = URL.createObjectURL(file);
    try {
      const image = h('img', { src: url });
      await image.decode();
      const scale = Math.min(1, LARGEST_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));
      const canvas = h('canvas', { width, height });
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, width, height);
      // A browser that cannot write WebP answers with a PNG, which keeps the transparency too.
      const type = hasTransparency(context, width, height) ? 'image/webp' : 'image/jpeg';
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.9));
      if (!blob) throw new Error('The browser could not save the picture.');
      return blob;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** Prepares a chosen file and returns the path it will have on the website. */
  async function addUpload(file) {
    const blob = await shrinkImage(file);
    const extension = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' }[blob.type];
    const bytes = await blob.arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hash = [...digest.slice(0, 4)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    const name = file.name
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    const path = `${IMAGE_FOLDER}/${name || 'picture'}-${hash}.${extension}`;
    keepUpload(path, blob);
    // Safari cannot always store a Blob, but it can store what is inside.
    const isStored = await withImageStore('readwrite', (store) => store.put({ bytes, type: blob.type }, path)).then(() => true, () => false);
    return { path, isStored };
  }

  // ---------- model ----------

  function normalizeFields(raw, fields) {
    const source = isObject(raw) ? raw : {};
    const result = {};
    for (const field of fields) {
      const value = source[field.key] ?? field.legacy?.(source);
      if (field.type === 'checkbox') {
        result[field.key] = typeof value === 'boolean' ? value : Boolean(field.fallback);
      } else if (field.type === 'lines' || field.type === 'tags' || field.type === 'images') {
        result[field.key] = toTextList(value);
      } else {
        result[field.key] = toText(value);
      }
    }
    return result;
  }

  const normalizeList = (raw, listName) =>
    toArray(raw).map((item) => normalizeFields(item, LISTS[listName].fields));

  /** Coerces any parsed JSON into the shape the editor expects, dropping unknown keys. */
  function normalize(raw) {
    const source = isObject(raw) ? raw : {};
    const profile = normalizeFields(source.profile, PROFILE_FIELDS);
    profile.socials = normalizeList(isObject(source.profile) ? source.profile.socials : [], 'socials');
    return {
      meta: { version: 1, updatedAt: toText(isObject(source.meta) ? source.meta.updatedAt : '') },
      profile,
      summary: toText(source.summary),
      highlights: normalizeList(source.highlights, 'highlights'),
      about: toTextList(source.about),
      skills: normalizeList(source.skills, 'skills'),
      experience: normalizeList(source.experience, 'experience'),
      education: normalizeList(source.education, 'education'),
      certifications: normalizeList(source.certifications, 'certifications'),
      achievements: normalizeList(source.achievements, 'achievements'),
      languages: normalizeList(source.languages, 'languages'),
    };
  }

  const serialize = (data) => `${JSON.stringify(data, null, 2)}\n`;

  function syncStatus() {
    const current = serialize(state.data);
    if (state.live !== null && current === state.live) return 'live';
    if (current === storage.read(localStorage, STORE.published)) return 'published';
    return 'draft';
  }

  function saveDraft() {
    const current = serialize(state.data);
    if (current === state.live) {
      storage.remove(localStorage, STORE.draft);
    } else {
      storage.write(localStorage, STORE.draft, current);
    }
    updateStatus();
  }

  /** Call after every edit. Pass rerender when the structure of the page changed. */
  function changed(rerender = false) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveDraft, 250);
    if (rerender) renderSection();
  }

  // ---------- form controls ----------

  function parseFieldValue(type, text) {
    if (type === 'lines') return text.split('\n').map((line) => line.trim()).filter(Boolean);
    if (type === 'tags') return text.split(',').map((tag) => tag.trim()).filter(Boolean);
    return text;
  }

  function displayFieldValue(type, value) {
    if (type === 'lines') return value.join('\n');
    if (type === 'tags') return value.join(', ');
    return value;
  }

  /** Builds one labelled control bound to target[field.key]. */
  function renderField(target, field, onEdit) {
    const id = `field-${++fieldCounter}`;
    const type = field.type || 'text';

    if (type === 'image' || type === 'images') return renderImageField(target, field, onEdit, id);

    if (type === 'checkbox') {
      const checkbox = h('input', { id, type: 'checkbox', checked: Boolean(target[field.key]) });
      checkbox.addEventListener('change', () => {
        target[field.key] = checkbox.checked;
        onEdit();
      });
      return { input: checkbox, element: h('div', { class: 'field field-check' }, checkbox, h('label', { for: id }, field.label)) };
    }

    const hintText = field.hint || (field.date ? DATE_HINT : '');
    const hintId = hintText ? `${id}-hint` : null;
    const isMultiline = type === 'textarea' || type === 'lines';
    const input = isMultiline
      ? h('textarea', { id, rows: type === 'lines' ? 6 : 4 })
      : h('input', { id, type: field.inputType || 'text', autocomplete: 'off', placeholder: field.date ? 'YYYY-MM' : ' ' });

    input.value = displayFieldValue(type, target[field.key]);
    if (field.date) input.pattern = DATE_PATTERN;
    if (hintId) input.setAttribute('aria-describedby', hintId);
    input.addEventListener('input', () => {
      target[field.key] = parseFieldValue(type, input.value);
      onEdit();
    });

    const element = h(
      'div',
      { class: field.wide ? 'field field-wide' : 'field' },
      h('label', { for: id }, field.label),
      input,
      hintText && h('p', { class: 'hint', id: hintId }, hintText),
    );
    return { input, element };
  }

  /** Shows the pictures of target[field.key] and lets the owner add, order and remove them. */
  function renderImageField(target, field, onEdit, id) {
    const isList = field.type === 'images';
    const read = () => (isList ? target[field.key] : [target[field.key]].filter(Boolean));
    const list = h('div', { class: 'pictures' });
    const notice = h('p', { class: 'hint', role: 'status' });
    const picker = h('input', { id, type: 'file', accept: IMAGE_TYPES, multiple: isList, hidden: true });
    const addButton = h('button', { type: 'button', class: 'btn btn-small', onclick: () => picker.click() });

    function write(paths) {
      target[field.key] = isList ? paths : (paths[0] ?? '');
      onEdit();
      draw();
    }

    function move(index, offset) {
      const paths = [...read()];
      [paths[index], paths[index + offset]] = [paths[index + offset], paths[index]];
      write(paths);
      list.children[index + offset].querySelector('a').focus();
    }

    function drawPicture(path, index, paths) {
      const url = imageUrl(path);
      const number = isList && paths.length > 1 ? ` ${index + 1}` : '';
      const image = h('img', { src: url, alt: '', loading: 'lazy' });
      const link = h('a', { href: url, target: '_blank', rel: 'noopener', 'aria-label': `Open picture${number}: ${path}` }, image);
      image.addEventListener('error', () => link.replaceChildren(h('span', { class: 'hint' }, 'No preview. This picture is not on the live site yet.')));
      const moveButton = (offset, sign, label) =>
        h(
          'button',
          {
            type: 'button',
            class: 'btn btn-small',
            disabled: !paths[index + offset],
            'aria-label': `${label}${number}`,
            onclick: () => move(index, offset),
          },
          sign,
        );
      return h(
        'div',
        { class: 'picture' },
        link,
        h(
          'div',
          { class: 'actions' },
          number && [moveButton(-1, '←', 'Move earlier: picture'), moveButton(1, '→', 'Move later: picture')],
          confirmButton('Remove', 'Sure?', () => {
            write(read().filter((_, position) => position !== index));
            addButton.focus();
          }),
        ),
      );
    }

    function draw() {
      const paths = read();
      list.replaceChildren(...paths.map(drawPicture));
      if (isList) addButton.textContent = paths.length > 0 ? 'Add more pictures' : 'Add pictures';
      else addButton.textContent = paths.length > 0 ? 'Replace picture' : 'Add picture';
    }

    picker.addEventListener('change', async () => {
      const files = [...picker.files];
      picker.value = '';
      if (files.length === 0) return;
      addButton.disabled = true;
      notice.textContent = 'Preparing…';
      const added = [];
      const problems = [];
      for (const file of files) {
        try {
          const { path, isStored } = await addUpload(file);
          added.push(path);
          if (!isStored) problems.push(`“${file.name}” could not be saved in this browser. Publish before you close this page.`);
        } catch {
          problems.push(`“${file.name}” could not be opened. Choose a PNG, JPG or WebP picture.`);
        }
      }
      addButton.disabled = false;
      if (added.length > 0) write(isList ? [...new Set([...read(), ...added])] : added);
      notice.textContent = [added.length > 0 && 'Added. It goes live when you publish.', ...problems].filter(Boolean).join(' ');
    });

    draw();
    const element = h(
      'div',
      { class: field.wide ? 'field field-wide' : 'field', role: 'group', 'aria-labelledby': `${id}-label` },
      h('span', { class: 'field-name', id: `${id}-label` }, field.label),
      list,
      h('div', { class: 'actions' }, addButton, picker),
      field.hint && h('p', { class: 'hint' }, field.hint),
      notice,
    );
    return { input: picker, element };
  }

  function renderFields(target, fields, onEdit) {
    const controls = {};
    const grid = h('div', { class: 'fields' });
    for (const field of fields) {
      const control = renderField(target, field, onEdit);
      controls[field.key] = control.input;
      grid.append(control.element);
    }
    return { grid, controls };
  }

  /** A delete button that asks for a second click instead of opening a dialog. */
  function confirmButton(label, confirmLabel, onConfirm) {
    let armed = false;
    let timer = 0;
    const button = h('button', { type: 'button', class: 'btn btn-small btn-danger' }, label);
    button.addEventListener('click', () => {
      if (armed) {
        clearTimeout(timer);
        onConfirm();
        return;
      }
      armed = true;
      button.textContent = confirmLabel;
      timer = setTimeout(() => {
        armed = false;
        button.textContent = label;
      }, 4000);
    });
    return button;
  }

  // ---------- list editor ----------

  function renderListItem(items, index, schema) {
    const item = items[index];
    const title = h('span', { class: 'item-title' });
    const sub = h('span', { class: 'item-sub' });
    const badge = h('span', { class: 'badge' }, 'Not in CV');

    const refreshSummary = () => {
      title.textContent = schema.title(item) || `New ${schema.noun}`;
      sub.textContent = schema.sub(item) || '';
      badge.hidden = !('cv' in item) || item.cv;
    };

    const { grid, controls } = renderFields(item, schema.fields, () => {
      refreshSummary();
      if (controls.current && controls.end) controls.end.disabled = item.current;
      changed();
    });
    if (controls.current && controls.end) controls.end.disabled = item.current;

    const move = (offset) => {
      const target = index + offset;
      if (target < 0 || target >= items.length) return;
      [items[index], items[target]] = [items[target], items[index]];
      state.focusItem = item;
      changed(true);
    };

    const group = schema.group?.(item);
    const isLatest = group && (index === 0 || schema.group(items[index - 1]) !== group);
    const promoteButton =
      isLatest &&
      h(
        'button',
        {
          type: 'button',
          class: 'btn btn-small',
          onclick: () => {
            const next = schema.promote(item);
            items.splice(index, 0, next);
            openItems.delete(item);
            openItems.add(next);
            state.focusItem = next;
            changed(true);
          },
        },
        'Add promotion',
      );

    const actions = h(
      'div',
      { class: 'actions actions-end' },
      promoteButton,
      h('button', { type: 'button', class: 'btn btn-small', disabled: index === 0, onclick: () => move(-1) }, 'Move up'),
      h(
        'button',
        { type: 'button', class: 'btn btn-small', disabled: index === items.length - 1, onclick: () => move(1) },
        'Move down',
      ),
      confirmButton('Delete', 'Click again to delete', () => {
        items.splice(index, 1);
        changed(true);
      }),
    );

    const details = h(
      'details',
      { class: 'item', open: openItems.has(item) },
      h('summary', null, title, sub, badge),
      h('div', { class: 'item-body' }, grid, actions),
    );
    details.addEventListener('toggle', () => {
      if (details.open) openItems.add(item);
      else openItems.delete(item);
    });

    refreshSummary();
    itemElements.set(item, details);
    return details;
  }

  function renderList(items, listName) {
    const schema = LISTS[listName];
    const addButton = h(
      'button',
      {
        type: 'button',
        class: 'btn btn-primary',
        onclick: () => {
          const item = normalizeFields({}, schema.fields);
          if (schema.addAtTop) items.unshift(item);
          else items.push(item);
          openItems.add(item);
          state.focusItem = item;
          changed(true);
        },
      },
      `Add ${schema.noun}`,
    );

    const list = h('div', { class: 'list' });
    if (items.length === 0) {
      list.append(h('p', { class: 'empty' }, `Nothing here yet. Add your first ${schema.noun}.`));
    }
    let index = 0;
    while (index < items.length) {
      const name = schema.group?.(items[index]);
      let end = index + 1;
      while (name && end < items.length && schema.group(items[end]) === name) end += 1;
      const rows = items.slice(index, end).map((_, offset) => renderListItem(items, index + offset, schema));
      if (rows.length > 1) {
        const latest = items[index];
        const period = formatRange(items[end - 1].start, latest.end, latest.current);
        list.append(
          h(
            'section',
            { class: 'item-group', 'aria-label': name },
            h('h2', { class: 'item-title' }, name),
            h('p', { class: 'item-sub' }, [period, `${rows.length} roles, one job on the website`].filter(Boolean).join(' · ')),
            ...rows,
          ),
        );
      } else {
        list.append(...rows);
      }
      index = end;
    }

    return [h('div', { class: 'actions' }, addButton), list];
  }

  // ---------- sections ----------

  const sectionHead = (title, lead) =>
    h('header', { class: 'section-head' }, h('h1', null, title), lead && h('p', { class: 'lead' }, lead));

  function renderProfile() {
    const { grid } = renderFields(state.data.profile, PROFILE_FIELDS, () => changed());
    return [
      sectionHead('Profile', 'Your name and contact details. They head both the website and the CV.'),
      h('div', { class: 'card' }, grid),
      h('h2', { class: 'subhead' }, 'Social links'),
      ...renderList(state.data.profile.socials, 'socials'),
    ];
  }

  function renderSummary() {
    const fields = [
      {
        key: 'summary',
        label: 'Professional summary',
        type: 'textarea',
        wide: true,
        hint: 'Three or four lines: your role, years of experience, core stack and strongest result. {years} becomes the current number of years.',
      },
      {
        key: 'about',
        label: 'About paragraphs',
        type: 'lines',
        wide: true,
        hint: `${WEBSITE_ONLY} One paragraph per line.`,
      },
    ];
    const { grid } = renderFields(state.data, fields, () => changed());
    return [
      sectionHead('Summary & about', 'The summary opens your CV. The about text is the longer story on the website.'),
      h('div', { class: 'card' }, grid),
      h('h2', { class: 'subhead' }, 'Key numbers'),
      h('p', { class: 'hint' }, `${WEBSITE_ONLY} They appear just below your name on the homepage.`),
      ...renderList(state.data.highlights, 'highlights'),
    ];
  }

  function renderListSection(section) {
    return [sectionHead(section.label, LIST_LEADS[section.list]), ...renderList(state.data[section.list], section.list)];
  }

  // ---------- ATS CV ----------

  const ICONS = {
    phone:
      'M2.18 3.46C1.38 4.97 3.43 8.57 5.43 10.57C7.43 12.57 11.03 14.62 12.54 13.82C14.07 13.01 14.42 12.18 13.49 11.39L11.68 9.93C11.5 9.79 11.28 9.7 11.05 9.7C10.82 9.69 10.59 9.76 10.4 9.89L9.54 10.49C9.41 10.58 9.26 10.63 9.1 10.63C8.94 10.63 8.79 10.58 8.66 10.49C8.29 10.22 7.72 9.76 6.98 9.02C6.24 8.29 5.78 7.71 5.51 7.34C5.42 7.21 5.37 7.06 5.37 6.9C5.37 6.74 5.42 6.59 5.51 6.46L6.11 5.6C6.39 5.21 6.37 4.69 6.07 4.32L4.61 2.51C3.82 1.58 2.99 1.93 2.18 3.46Z',
    email: 'M3 3A1 1 0 0 0 2 4L8 7L14 4A1 1 0 0 0 13 3ZM14 6L8 9L2 6V12A1 1 0 0 0 3 13H13A1 1 0 0 0 14 12Z',
    website: 'M13.85 6.71L2.54 2.46L6.78 13.78L8.47 9.82L11.73 13.07L13.14 11.66L9.89 8.4Z',
    location: 'M8 2A5 5 0 0 1 13 7C13 10.5 8 14 8 14C8 14 3 10.5 3 7A5 5 0 0 1 8 2ZM8 5A2 2 0 1 0 8 9A2 2 0 1 0 8 5Z',
    link: 'M9.21 5H5V4H11V10H10V5.78L4.99 10.79L4.2 10.01Z',
  };

  const isWebUrl = (url) => /^https?:\/\//i.test(url);

  /** Puts the full years since a "YYYY-MM" month in place of {years}. The website does the same in src/lib/years.js. */
  function fillYears(text, since) {
    const match = /^(\d{4})-(\d{1,2})$/.exec(since.trim());
    if (!match) return text;
    const today = new Date();
    const months = (today.getFullYear() - Number(match[1])) * 12 + today.getMonth() + 1 - Number(match[2]);
    return text.replaceAll('{years}', String(Math.max(0, Math.floor(months / 12))));
  }

  /** 2022-11 becomes 11/2022; a year alone stays as it is. */
  const cvDate = (date) => date.split('-').reverse().join('/');
  const cvRange = (start, end, current) => [cvDate(start), current ? 'Present' : cvDate(end)].filter(Boolean).join(' - ');

  /** One plain structure that feeds both the printable sheet and the text export. */
  function buildCv() {
    const { data, priv } = state;
    const profile = data.profile;
    const onCv = (list) => list.filter((item) => item.cv);
    const joinOrg = (...parts) => parts.filter(Boolean).join(' - ');

    const sections = [];
    if (data.summary.trim()) {
      sections.push({ title: 'Summary', paragraphs: [fillYears(data.summary.trim(), data.profile.careerStart)] });
    }

    const experience = onCv(data.experience);
    if (experience.length > 0) {
      sections.push({
        title: 'Experience',
        entries: experience.map((job) => ({
          title: job.role,
          date: cvRange(job.start, job.end, job.current),
          org: joinOrg(job.company, job.type, job.location),
          url: job.url,
          paragraphs: job.summary.trim() ? [job.summary.trim()] : [],
          bullets: job.bullets,
        })),
      });
    }

    const education = onCv(data.education);
    if (education.length > 0) {
      sections.push({
        title: 'Education',
        entries: education.map((school) => ({
          title: school.degree,
          date: cvRange(school.start, school.end, false),
          org: joinOrg(school.school, school.location),
          paragraphs: [],
          bullets: school.details,
        })),
      });
    }

    const skills = onCv(data.skills).filter((group) => group.items.length > 0);
    if (skills.length > 0) {
      sections.push({
        title: 'Skills',
        bullets: skills.map((group) => [group.category, group.items.join(', ')].filter(Boolean).join(': ')),
      });
    }

    const certifications = onCv(data.certifications);
    if (certifications.length > 0) {
      sections.push({
        title: 'Certifications',
        bullets: certifications.map((cert) => {
          const date = cvDate(cert.date);
          return [cert.name, cert.issuer].filter(Boolean).join(', ') + (date ? ` (${date})` : '');
        }),
      });
    }

    const achievements = onCv(data.achievements);
    if (achievements.length > 0) {
      sections.push({
        title: 'Projects & Achievements',
        entries: achievements.map((entry) => ({
          title: entry.title,
          date: cvDate(entry.date),
          org: entry.organization,
          paragraphs: entry.description.trim() ? [entry.description.trim()] : [],
          bullets: [],
        })),
      });
    }

    const languages = onCv(data.languages).filter((language) => language.name.trim());
    if (languages.length > 0) {
      sections.push({
        title: 'Languages',
        paragraphs: [
          languages.map((language) => (language.level ? `${language.name} (${language.level})` : language.name)).join(', '),
        ],
      });
    }

    return {
      name: profile.name,
      headline: profile.headline,
      photo: imageUrl(profile.photo),
      contact: [
        { icon: 'phone', text: priv.phone.trim() },
        { icon: 'email', text: profile.email, url: `mailto:${profile.email}` },
        { icon: 'website', text: bareUrl(profile.website), url: isWebUrl(profile.website) && profile.website },
        { icon: 'location', text: profile.location },
      ].filter((row) => row.text),
      sections,
    };
  }

  function svg(tag, attributes, ...children) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    element.append(...children);
    return element;
  }

  const cvIcon = (name) =>
    svg('svg', { class: 'cv-icon', viewBox: '0 0 16 16', 'aria-hidden': 'true' }, svg('path', { d: ICONS[name], 'fill-rule': 'evenodd' }));
  const dottedLine = () => svg('svg', { class: 'cv-dots', 'aria-hidden': 'true' }, svg('line', { x1: '0.66pt', y1: '50%', x2: '100%', y2: '50%' }));
  const maybeLink = (text, url) => (url ? h('a', { href: url, target: '_blank', rel: 'noopener' }, text) : text);

  const bulletList = (bullets) => h('ul', null, bullets.map((bullet) => h('li', null, bullet)));

  function renderCvEntry(entry) {
    return h(
      'div',
      { class: 'cv-entry' },
      h('div', { class: 'cv-row' }, h('h3', null, entry.title), entry.date && h('span', { class: 'cv-date' }, entry.date)),
      entry.org &&
        h('p', { class: 'cv-org' }, isWebUrl(entry.url) ? maybeLink([entry.org, ' ', cvIcon('link')], entry.url) : entry.org),
      entry.paragraphs.map((paragraph) => h('p', null, paragraph)),
      entry.bullets.length > 0 && bulletList(entry.bullets),
    );
  }

  function renderCvSheet(cv) {
    return h(
      'article',
      { class: 'sheet' },
      h(
        'header',
        { class: 'cv-head' },
        cv.photo && h('img', { class: 'cv-photo', src: cv.photo, alt: '', onerror: (event) => event.target.remove() }),
        h(
          'div',
          { class: 'cv-title' },
          h('h1', null, cv.name || 'Your name'),
          cv.headline && h('p', { class: 'cv-headline' }, cv.headline),
        ),
        h(
          'ul',
          { class: 'cv-contact' },
          cv.contact.map((row) => h('li', null, cvIcon(row.icon), maybeLink(row.text, row.url))),
        ),
      ),
      cv.sections.map((section) =>
        h(
          'section',
          null,
          h('h2', null, section.title, dottedLine()),
          (section.paragraphs || []).map((paragraph) => h('p', null, paragraph)),
          (section.entries || []).map(renderCvEntry),
          section.bullets && bulletList(section.bullets),
        ),
      ),
    );
  }

  function cvToText(cv) {
    const lines = [cv.name, cv.headline, cv.contact.map((row) => row.text).join(' | ')].filter(Boolean);
    for (const section of cv.sections) {
      lines.push('', section.title.toUpperCase());
      for (const paragraph of section.paragraphs || []) lines.push(paragraph);
      for (const [index, entry] of (section.entries || []).entries()) {
        if (index > 0) lines.push('');
        lines.push([entry.title, entry.date].filter(Boolean).join(' | '));
        if (entry.org) lines.push(entry.org);
        lines.push(...entry.paragraphs);
        lines.push(...entry.bullets.map((bullet) => `- ${bullet}`));
      }
      for (const bullet of section.bullets || []) lines.push(`- ${bullet}`);
    }
    return `${lines.join('\n')}\n`;
  }

  const cvFileName = () => `CV ${state.data.profile.name.trim() || 'resume'}`;

  function downloadFile(name, text, mimeType) {
    const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
    const link = h('a', { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderCvSection() {
    const sheetWrap = h('div', { class: 'sheet-wrap' }, renderCvSheet(buildCv()));
    const feedback = h('p', { class: 'hint', role: 'status' });

    const phone = renderField(
      state.priv,
      {
        key: 'phone',
        label: 'Phone number (private)',
        hint: 'Kept in this browser only. It is never written to the data file or published to the website.',
      },
      () => {
        storage.write(localStorage, STORE.priv, JSON.stringify(state.priv));
        sheetWrap.replaceChildren(renderCvSheet(buildCv()));
      },
    );

    const copyText = async () => {
      try {
        await navigator.clipboard.writeText(cvToText(buildCv()));
        feedback.textContent = 'CV text copied.';
      } catch {
        feedback.textContent = 'Copying was blocked by the browser. Use “Download .txt” instead.';
      }
    };

    return [
      h(
        'div',
        { class: 'no-print' },
        sectionHead(
          'ATS CV',
          'Built from your data, with standard headings and real text, so applicant tracking systems can read it.',
        ),
      ),
      h(
        'div',
        { class: 'card no-print' },
        h('div', { class: 'fields' }, phone.element),
        h(
          'div',
          { class: 'actions' },
          h('button', { type: 'button', class: 'btn btn-primary', onclick: () => window.print() }, 'Save as PDF'),
          h(
            'button',
            {
              type: 'button',
              class: 'btn',
              onclick: () => downloadFile(`${cvFileName()}.txt`, cvToText(buildCv()), 'text/plain;charset=utf-8'),
            },
            'Download .txt',
          ),
          h('button', { type: 'button', class: 'btn', onclick: copyText }, 'Copy text'),
        ),
        h(
          'p',
          { class: 'hint' },
          'In the print dialog choose “Save as PDF” and turn off “Headers and footers”. Entries marked “Not in CV” are left out.',
        ),
        feedback,
      ),
      sheetWrap,
    ];
  }

  // ---------- publish & backup ----------

  const readToken = () => storage.read(sessionStorage, STORE.token) || storage.read(localStorage, STORE.token) || '';

  async function toBase64(content) {
    const bytes = new Uint8Array(await new Blob([content]).arrayBuffer());
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    return btoa(binary);
  }

  function githubErrorMessage(status) {
    if (status === 401) return 'GitHub rejected the token. Check that you pasted all of it and that it has not expired.';
    if (status === 403) return 'This token cannot write to the repository. It needs the “Contents: Read and write” permission.';
    if (status === 404) return 'GitHub could not find that repository or branch, or the token has no access to it.';
    if (status === 409 || status === 422) return 'The website changed on GitHub at the same moment. Publish again to retry.';
    return `GitHub answered with an unexpected error (${status}). Try again in a moment.`;
  }

  /** Puts the data file and all new pictures on GitHub in one commit, so the site is rebuilt once. */
  async function publishToGithub(message, onProgress) {
    const { owner, repo, branch, path } = state.github;
    const token = readToken();
    if (!owner || !repo || !branch || !path) throw new Error('Fill in the repository owner, name, branch and file path first.');
    if (!token) throw new Error('Paste your GitHub token first.');
    if (!state.data.profile.name.trim()) throw new Error('Add your full name in Profile before publishing.');

    const encodePath = (value) => value.split('/').filter(Boolean).map(encodeURIComponent).join('/');
    const github = async (method, address, body) => {
      const response = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/${address}`,
        {
          method,
          cache: 'no-store',
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${token}`,
            'X-GitHub-Api-Version': '2022-11-28',
          },
          body: body && JSON.stringify(body),
        },
      );
      if (!response.ok) throw new Error(githubErrorMessage(response.status));
      return response.json();
    };

    const branchAddress = `heads/${encodePath(branch)}`;
    const parent = (await github('GET', `ref/${branchAddress}`)).object.sha;
    const baseTree = (await github('GET', `commits/${parent}`)).tree.sha;

    const used = imagePathsIn(state.data);
    const newImages = [...uploads].filter(([imagePath]) => used.has(imagePath));
    const live = imagePathsIn(state.live ? JSON.parse(state.live) : null);
    const unknown = [...used].filter((imagePath) => !uploads.has(imagePath) && !live.has(imagePath));
    if (unknown.length > 0) {
      const { tree } = await github('GET', `trees/${baseTree}?recursive=1`);
      const missing = unknown.filter((imagePath) => !tree.some((file) => file.path === imagePath));
      if (missing.length > 0) {
        throw new Error(`These pictures are not in this browser or on GitHub. Remove them or add them again: ${missing.join(', ')}`);
      }
    }

    const files = [];
    for (const [index, [imagePath, { blob }]] of newImages.entries()) {
      onProgress(`Sending picture ${index + 1} of ${newImages.length}…`);
      const { sha } = await github('POST', 'blobs', { content: await toBase64(blob), encoding: 'base64' });
      files.push({ path: imagePath, mode: '100644', type: 'blob', sha });
    }

    onProgress('Publishing…');
    state.data.meta.updatedAt = today();
    const content = serialize(state.data);
    files.push({ path: path.split('/').filter(Boolean).join('/'), mode: '100644', type: 'blob', content });
    const tree = await github('POST', 'trees', { base_tree: baseTree, tree: files });
    const commit = await github('POST', 'commits', {
      message: message.trim() || 'Update resume data',
      tree: tree.sha,
      parents: [parent],
    });
    // Without "force", GitHub refuses this if someone else changed the branch in the meantime.
    await github('PATCH', `refs/${branchAddress}`, { sha: commit.sha });

    storage.write(localStorage, STORE.published, content);
    saveDraft();
  }

  function renderPublishSection() {
    const result = h('p', { class: 'notice', role: 'status' });
    const showResult = (text, kind) => {
      result.className = kind ? `notice notice-${kind}` : 'notice';
      result.textContent = text;
    };

    // GitHub settings
    const githubFields = [
      { key: 'owner', label: 'Repository owner' },
      { key: 'repo', label: 'Repository name' },
      { key: 'branch', label: 'Branch' },
      { key: 'path', label: 'Data file path' },
    ];
    const { grid: githubGrid } = renderFields(state.github, githubFields, () => {
      storage.write(localStorage, STORE.github, JSON.stringify(state.github));
    });

    const remember = h('input', {
      id: 'remember-token',
      type: 'checkbox',
      checked: Boolean(storage.read(localStorage, STORE.token)),
    });
    const tokenInput = h('input', { id: 'github-token', type: 'password', autocomplete: 'off', value: readToken() });
    tokenInput.setAttribute('aria-describedby', 'github-token-hint');
    const storeToken = () => {
      const token = tokenInput.value.trim();
      storage.remove(sessionStorage, STORE.token);
      storage.remove(localStorage, STORE.token);
      if (!token) return;
      storage.write(sessionStorage, STORE.token, token);
      if (remember.checked) storage.write(localStorage, STORE.token, token);
    };
    tokenInput.addEventListener('input', storeToken);
    remember.addEventListener('change', storeToken);

    const messageInput = h('input', { id: 'commit-message', type: 'text', value: 'Update resume data', autocomplete: 'off' });
    const publishButton = h('button', { type: 'submit', class: 'btn btn-primary' }, 'Publish to GitHub');

    const form = h(
      'form',
      { class: 'card' },
      h('h2', { class: 'subhead' }, 'Publish to the live site'),
      h(
        'p',
        { class: 'hint' },
        'Publishing sends your text and new pictures to your GitHub repository. GitHub then rebuilds the homepage and the CV download, usually within a few minutes.',
      ),
      githubGrid,
      h(
        'div',
        { class: 'fields' },
        h(
          'div',
          { class: 'field field-wide' },
          h('label', { for: 'github-token' }, 'GitHub token'),
          tokenInput,
          h(
            'p',
            { class: 'hint', id: 'github-token-hint' },
            'Create a fine-grained personal access token in GitHub (Settings, Developer settings) that is limited to this one repository, with “Contents” set to “Read and write”. It stays in this browser and is sent only to api.github.com.',
          ),
        ),
        h('div', { class: 'field field-check field-wide' }, remember, h('label', { for: 'remember-token' }, 'Remember the token on this device')),
        h('div', { class: 'field field-wide' }, h('label', { for: 'commit-message' }, 'Change note'), messageInput),
      ),
      h('div', { class: 'actions' }, publishButton),
      result,
    );

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      publishButton.disabled = true;
      showResult('Publishing…');
      try {
        await publishToGithub(messageInput.value, showResult);
        showResult('Published. The live site updates in a few minutes.');
      } catch (error) {
        const offline = error instanceof TypeError;
        showResult(offline ? 'Could not reach GitHub. Check your connection and try again.' : error.message, 'error');
      } finally {
        publishButton.disabled = false;
      }
    });

    // Backup
    const fileInput = h('input', { id: 'import-file', type: 'file', accept: 'application/json,.json', hidden: true });
    fileInput.addEventListener('change', async () => {
      const [file] = fileInput.files;
      fileInput.value = '';
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!isObject(parsed)) throw new Error('not an object');
        state.data = normalize(parsed);
        changed(true);
        // The section was re-rendered, so report the result on the new notice.
        const notice = $('#backup-result');
        if (notice) notice.textContent = `Imported ${file.name}. Review it, then publish.`;
      } catch {
        backupResult.className = 'notice notice-error';
        backupResult.textContent = 'That file is not a valid resume data file. Choose a .json file exported from this page.';
      }
    });

    const backupResult = h('p', { class: 'notice', id: 'backup-result', role: 'status' });
    const canDiscard = state.live !== null && syncStatus() !== 'live';

    const backup = h(
      'div',
      { class: 'card' },
      h('h2', { class: 'subhead' }, 'Backup'),
      h(
        'p',
        { class: 'hint' },
        'Your edits are saved in this browser as you type. Export a copy before clearing browser data or switching devices. The copy holds your text; new pictures are only in this browser until you publish.',
      ),
      h(
        'div',
        { class: 'actions' },
        h(
          'button',
          {
            type: 'button',
            class: 'btn',
            onclick: () => downloadFile('resume.json', serialize(state.data), 'application/json'),
          },
          'Export JSON',
        ),
        h('button', { type: 'button', class: 'btn', onclick: () => fileInput.click() }, 'Import JSON'),
        fileInput,
        canDiscard &&
          confirmButton('Discard my changes', 'Click again to discard', () => {
            state.data = normalize(JSON.parse(state.live));
            storage.remove(localStorage, STORE.published);
            for (const path of [...uploads.keys()]) dropUpload(path);
            changed(true);
          }),
      ),
      backupResult,
    );

    return [
      sectionHead(
        'Publish & backup',
        'This page is public, but it cannot change your site on its own. Only someone holding your GitHub token can publish.',
      ),
      form,
      backup,
    ];
  }

  // ---------- page chrome ----------

  function updateStatus() {
    const status = syncStatus();
    const labels = {
      live: 'In sync with the live data',
      published: 'Published. The live site updates in a few minutes.',
      draft: 'Unpublished changes, saved in this browser',
    };
    const element = $('#status');
    element.className = `status status-${status}`;
    element.textContent = labels[status];
  }

  function renderNav() {
    const links = SECTIONS.map((section) =>
      h(
        'a',
        {
          href: `#${section.id}`,
          class: section.gap ? 'nav-gap' : '',
          'aria-current': section.id === state.section ? 'page' : null,
        },
        h('span', null, section.label),
        section.list && h('span', { class: 'count' }, String(state.data[section.list].length)),
      ),
    );
    $('#nav').replaceChildren(...links);
  }

  function renderSection() {
    const section = SECTIONS.find((entry) => entry.id === state.section);
    // Browsers use the page title as the PDF's title and suggested file name.
    document.title = section.id === 'cv' ? cvFileName() : 'Portfolio admin';
    let content;
    if (section.id === 'profile') content = renderProfile();
    else if (section.id === 'summary') content = renderSummary();
    else if (section.id === 'cv') content = renderCvSection();
    else if (section.id === 'publish') content = renderPublishSection();
    else content = renderListSection(section);

    const notices = [];
    if (state.loadError) {
      notices.push(
        h(
          'p',
          { class: 'notice notice-warn no-print' },
          'The live data file (data/resume.json) could not be loaded, so you are editing the copy saved in this browser. Open this page from your website or a local web server, not as a file.',
        ),
      );
    }

    $('#main').replaceChildren(...notices, ...content);
    renderNav();

    if (state.focusItem) {
      const details = itemElements.get(state.focusItem);
      state.focusItem = null;
      if (details) details.querySelector('summary').focus();
    }
  }

  function showSectionFromHash() {
    const id = location.hash.slice(1);
    state.section = SECTIONS.some((section) => section.id === id) ? id : 'profile';
    renderSection();
    window.scrollTo(0, 0);
  }

  async function init() {
    const githubKeys = Object.keys(GITHUB_DEFAULTS).map((key) => ({ key }));
    state.priv = normalizeFields(storage.readJson(STORE.priv), [{ key: 'phone' }]);
    state.github = normalizeFields(storage.readJson(STORE.github) || GITHUB_DEFAULTS, githubKeys);

    let live = null;
    try {
      const response = await fetch(DATA_URL, { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      live = normalize(await response.json());
    } catch {
      state.loadError = true;
    }
    state.live = live ? serialize(live) : null;

    const draft = storage.readJson(STORE.draft);
    // A draft saved before a new part of the data existed takes that part from the live file.
    state.data = draft ? normalize({ ...live, ...draft }) : live || normalize({});

    window.addEventListener('hashchange', showSectionFromHash);
    showSectionFromHash();
    saveDraft(); // drops a stored draft that already matches the live data, and sets the status

    // Last, because the page must not wait for it: the build prints the CV as soon as the page is there.
    await loadUploads();
    if (uploads.size > 0) renderSection();
  }

  init();
})();

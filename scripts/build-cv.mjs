// Prints the admin page's ATS CV to a PDF inside dist/, so the public download always
// matches data/resume.json. Runs after `astro build`. Needs Chrome or Edge; set
// CHROME_PATH if yours is installed somewhere unusual.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cvPath } from '../src/lib/cv-file.js';

const TIMEOUT_MS = 60_000;
const DIST = fileURLToPath(new URL('../dist', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

const BROWSERS = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
];

function startServer() {
  const requested = new Set();
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    requested.add(pathname);
    const file = resolve(join(DIST, decodeURIComponent(pathname), pathname.endsWith('/') ? 'index.html' : ''));
    try {
      if (!file.startsWith(DIST + sep)) throw new Error('outside dist');
      const body = await readFile(file);
      response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done({ server, requested })));
}

function printToPdf(browser, url, output, profileDir) {
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    `--user-data-dir=${profileDir}`,
    '--virtual-time-budget=5000',
    '--no-pdf-header-footer',
    `--print-to-pdf=${output}`,
    url,
  ];
  return new Promise((done, fail) => {
    const child = spawn(browser, args, { stdio: 'ignore', timeout: TIMEOUT_MS });
    child.on('error', fail);
    child.on('exit', (code, signal) => (code === 0 ? done() : fail(new Error(`Browser stopped with ${signal ?? code}.`))));
  });
}

const browser = BROWSERS.find((path) => path && existsSync(path));
if (!browser) throw new Error('No Chrome or Edge found to generate the CV. Set CHROME_PATH to its location.');

const { profile } = JSON.parse(await readFile(join(DIST, 'data/resume.json'), 'utf8'));
const relativePath = cvPath(profile.name);
const output = join(DIST, relativePath);
await mkdir(dirname(output), { recursive: true });

const { server, requested } = await startServer();
const profileDir = await mkdtemp(join(tmpdir(), 'build-cv-'));
try {
  await printToPdf(browser, `http://127.0.0.1:${server.address().port}/admin/#cv`, output, profileDir);
  // The page only asks for the photo once the CV is on it. Without this check an empty CV could go live.
  const photo = profile.photo?.trim().replace(/^\/*/, '/');
  const isDrawn = requested.has(photo && photo !== '/' ? encodeURI(photo) : '/data/resume.json');
  if (!isDrawn) throw new Error('The CV was printed before its content was there.');
  const pdf = await readFile(output);
  if (pdf.subarray(0, 5).toString() !== '%PDF-') throw new Error('The browser did not write a valid PDF.');
  console.log(`CV written to dist/${relativePath} (${Math.round(pdf.length / 1024)} KB)`);
} finally {
  server.close();
  server.closeAllConnections();
  // Windows can hold the profile's files for a moment after the browser exits.
  await rm(profileDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
}

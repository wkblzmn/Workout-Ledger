import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLocalEnv } from '../lib/env.js';
import authHandler from '../api/auth.js';
import healthHandler from '../api/health.js';
import bootstrapHandler from '../api/bootstrap.js';
import sessionsHandler from '../api/sessions.js';
import sessionByIdHandler from '../api/sessions/[id].js';
import templatesHandler from '../api/templates.js';
import templateByIdHandler from '../api/templates/[id].js';
import checkinsHandler from '../api/checkins.js';
import checkinByIdHandler from '../api/checkins/[id].js';
import settingsHandler from '../api/settings.js';

loadLocalEnv();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const PORT = Number(process.env.PORT || 3000);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

export function createAppServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    req.query = Object.fromEntries(url.searchParams.entries());

    if (pathname === '/api/health') return healthHandler(req, res);
    if (pathname === '/api/auth') return authHandler(req, res);
    if (pathname === '/api/bootstrap') return bootstrapHandler(req, res);
    if (pathname === '/api/sessions') return sessionsHandler(req, res);
    if (pathname === '/api/templates') return templatesHandler(req, res);
    if (pathname === '/api/checkins') return checkinsHandler(req, res);
    if (pathname === '/api/settings') return settingsHandler(req, res);

    const sessionIdMatch = /^\/api\/sessions\/([^/]+)\/?$/.exec(pathname);
    if (sessionIdMatch) {
      req.query.id = decodeURIComponent(sessionIdMatch[1]);
      return sessionByIdHandler(req, res);
    }

    const templateIdMatch = /^\/api\/templates\/([^/]+)\/?$/.exec(pathname);
    if (templateIdMatch) {
      req.query.id = decodeURIComponent(templateIdMatch[1]);
      return templateByIdHandler(req, res);
    }

    const checkinIdMatch = /^\/api\/checkins\/([^/]+)\/?$/.exec(pathname);
    if (checkinIdMatch) {
      req.query.id = decodeURIComponent(checkinIdMatch[1]);
      return checkinByIdHandler(req, res);
    }

    if (pathname.startsWith('/api/')) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'API route not found.' }));
      return;
    }

    // Serve static files from public/
    const requestedPath = pathname === '/' ? '/index.html' : pathname;
    const safePath = path.normalize(requestedPath).replace(/^(\.\.[/\\])+/, '');
    const fullPath = path.join(PUBLIC_DIR, safePath);

    if (!fullPath.startsWith(PUBLIC_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(fullPath).pipe(res);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createAppServer();
  server.listen(PORT, () => {
    console.log(`Workout Ledger dev server running at http://localhost:${PORT}`);
  });
}

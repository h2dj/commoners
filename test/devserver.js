// 테스트용: Vercel 라우팅을 흉내 내어 public/과 api/ 함수를 제공합니다(DB는 PGlite).
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {useDatabase} from '../lib/store.js';
import results from '../api/results.js';
import list from '../api/admin/results/index.js';
import remove from '../api/admin/results/[id].js';
import stats from '../api/stats.js';
import mine from '../api/mine.js';
import wishes from '../api/wishes.js';
import removeWish from '../api/admin/wishes/[id].js';

export async function start(port = 0) {
    const pg = new PGlite();
    useDatabase(async (text, params) => (await pg.query(text, params)).rows);
    const types = {html: 'text/html', js: 'text/javascript', json: 'application/json', css: 'text/css'};
    const server = createServer(async (req, res) => {
        const url = new URL(req.url, 'http://x');
        req.query = Object.fromEntries(url.searchParams);
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const raw = Buffer.concat(chunks).toString();
        try { req.body = raw ? JSON.parse(raw) : undefined; } catch { req.body = raw; }
        if (url.pathname === '/api/results') return results(req, res);
        if (url.pathname === '/api/admin/results') return list(req, res);
        if (url.pathname === '/api/stats') return stats(req, res);
        if (url.pathname === '/api/mine') return mine(req, res);
        if (url.pathname === '/api/wishes') return wishes(req, res);
        const w = url.pathname.match(/^\/api\/admin\/wishes\/([^/]+)$/);
        if (w) { req.query.id = w[1]; return removeWish(req, res); }
        const m = url.pathname.match(/^\/api\/admin\/results\/([^/]+)$/);
        if (m) { req.query.id = m[1]; return remove(req, res); }
        const file = url.pathname === '/' ? 'index.html' : url.pathname === '/admin' ? 'admin.html' : url.pathname === '/stats' ? 'stats.html' : url.pathname.slice(1);
        try {
            const body = await readFile(new URL('../public/' + file, import.meta.url));
            res.setHeader('Content-Type', types[file.split('.').pop()] + '; charset=utf-8');
            res.end(body);
        } catch { res.statusCode = 404; res.end(); }
    });
    await new Promise(r => server.listen(port, '127.0.0.1', r));
    return {server, url: `http://127.0.0.1:${server.address().port}`, close: () => { server.close(); return pg.close(); }};
}

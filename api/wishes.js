import {allow, send, storeFailed} from '../lib/http.js';
import {insertWish} from '../lib/store.js';
import {wish} from '../lib/validate.js';

// POST /api/wishes {id, code, text, device_id?}: 빈고에 바라는 한 가지 저장
export default async function handler(req, res) {
    if (!allow(req, res, 'POST')) return;
    const length = Number(req.headers['content-length'] ?? 0);
    let record = null;
    if (Number.isInteger(length) && length >= 1 && length <= 4096) {
        try {
            record = wish(typeof req.body === 'string' ? JSON.parse(req.body) : req.body);
        } catch {
            record = null;
        }
    }
    if (!record) {
        send(res, 400, {error: '글을 1~200자로 적었는지 확인해 주세요.'});
        return;
    }
    try {
        send(res, (await insertWish(record)) ? 201 : 200, {saved: true});
    } catch (error) {
        storeFailed(res, error);
    }
}

import {allow, send} from '../lib/http.js';
import {insertResult} from '../lib/store.js';
import {submission} from '../lib/validate.js';

export default async function handler(req, res) {
    if (!allow(req, res, 'POST')) return;
    if (String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase() !== 'application/json') {
        send(res, 415, {error: '저장 요청 형식을 확인해 주세요.'});
        return;
    }
    const length = Number(req.headers['content-length'] ?? 0);
    let record = null;
    if (Number.isInteger(length) && length >= 1 && length <= 2048) {
        try {
            record = submission(typeof req.body === 'string' ? JSON.parse(req.body) : req.body);
        } catch {
            record = null;
        }
    }
    if (!record) {
        send(res, 400, {error: '이름·별명과 결과 형식을 확인해 주세요.'});
        return;
    }
    try {
        const created = await insertResult(record);
        send(res, created ? 201 : 200, {saved: true});
    } catch (error) {
        console.error(error);
        send(res, 503, {error: '저장소에 연결하지 못했어요. 다시 시도해 주세요.'});
    }
}

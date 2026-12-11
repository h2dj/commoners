import {allow, isAdmin, send, storeFailed} from '../../../lib/http.js';
import {listResults} from '../../../lib/store.js';

export default async function handler(req, res) {
    if (!allow(req, res, 'GET') || !isAdmin(req, res)) return;
    const raw = req.query?.offset ?? '0';
    const offset = /^\d{1,10}$/.test(String(raw)) ? Number(raw) : NaN;
    if (!(offset >= 0 && offset <= 2_000_000_000)) {
        send(res, 400, {error: '목록 범위를 확인해 주세요.'});
        return;
    }
    try {
        send(res, 200, await listResults(offset));
    } catch (error) {
        storeFailed(res, error);
    }
}

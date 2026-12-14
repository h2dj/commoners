import {allow, isAdmin, send, storeFailed} from '../../../lib/http.js';
import {deleteAllResults, listResults, listWishes} from '../../../lib/store.js';

export default async function handler(req, res) {
    if (!allow(req, res, 'GET', 'DELETE') || !isAdmin(req, res)) return;
    if (req.method === 'DELETE') {
        // 전체 초기화: 실수 방지를 위해 ?confirm=all 이 있어야 합니다.
        if (req.query?.confirm !== 'all') {
            send(res, 400, {error: '전체 초기화 확인 값이 필요해요.'});
            return;
        }
        try {
            send(res, 200, await deleteAllResults());
        } catch (error) {
            storeFailed(res, error);
        }
        return;
    }
    const raw = req.query?.offset ?? '0';
    const offset = /^\d{1,10}$/.test(String(raw)) ? Number(raw) : NaN;
    if (!(offset >= 0 && offset <= 2_000_000_000)) {
        send(res, 400, {error: '목록 범위를 확인해 주세요.'});
        return;
    }
    try {
        send(res, 200, {...await listResults(offset), wishes: await listWishes({withId: true})});
    } catch (error) {
        storeFailed(res, error);
    }
}

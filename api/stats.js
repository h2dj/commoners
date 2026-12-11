import {allow, send, storeFailed} from '../lib/http.js';
import {countResults} from '../lib/store.js';

// 공개 집계: 이름·개별 기록 없이 유형별 건수만 돌려줍니다.
export default async function handler(req, res) {
    if (!allow(req, res, 'GET')) return;
    try {
        send(res, 200, await countResults());
    } catch (error) {
        storeFailed(res, error);
    }
}

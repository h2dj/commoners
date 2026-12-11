import {allow, send, storeFailed} from '../lib/http.js';
import {countResults, listWishes} from '../lib/store.js';

// 공개 집계: 이름·개별 기록 없이 유형별 수와, 빈고에 바라는 것(글·유형·시각)만 돌려줍니다.
export default async function handler(req, res) {
    if (!allow(req, res, 'GET')) return;
    try {
        send(res, 200, {...await countResults(), wishes: await listWishes()});
    } catch (error) {
        storeFailed(res, error);
    }
}

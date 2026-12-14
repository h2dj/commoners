import {allow, send, storeFailed} from '../lib/http.js';
import {countResults, listTags, listWishes} from '../lib/store.js';
import {normalizeTag} from '../lib/validate.js';

// 공개 집계: 이름·개별 기록 없이 유형별 수와, 빈고에 바라는 것(글·유형·시각)만 돌려줍니다.
export default async function handler(req, res) {
    if (!allow(req, res, 'GET')) return;
    // ?tag=행사태그 로 그 행사만 볼 수 있습니다.
    const tag = normalizeTag(req.query?.tag ?? null);
    if (tag === undefined) {
        send(res, 400, {error: '행사 태그를 확인해 주세요.'});
        return;
    }
    try {
        send(res, 200, {tag, ...await countResults(tag), wishes: await listWishes({tag}), tags: await listTags()});
    } catch (error) {
        storeFailed(res, error);
    }
}

import {createHash, timingSafeEqual} from 'node:crypto';
import {StoreError} from './store.js';

export function send(res, status, payload) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(payload));
}

const digest = value => createHash('sha256').update(value).digest();

// COMMONER_ADMIN_KEY 환경 변수와 Authorization: Bearer 값을 비교합니다.
// 키의 앞뒤 공백은 무시하고, 한글 등도 쓸 수 있도록 URL 인코딩해 비교합니다.
export const MIN_KEY_LENGTH = 12;

export function isAdmin(req, res) {
    const key = (process.env.COMMONER_ADMIN_KEY ?? '').trim();
    if (!key) {
        send(res, 500, {error: '서버에 관리자 키가 없어요. Vercel 환경 변수 COMMONER_ADMIN_KEY를 추가한 뒤 Redeploy 해 주세요.'});
        return false;
    }
    if ([...key].length < MIN_KEY_LENGTH) {
        send(res, 500, {error: `서버의 관리자 키가 너무 짧아요. COMMONER_ADMIN_KEY를 ${MIN_KEY_LENGTH}자 이상으로 바꾼 뒤 Redeploy 해 주세요.`});
        return false;
    }
    const supplied = String(req.headers.authorization ?? '');
    if (timingSafeEqual(digest(supplied), digest('Bearer ' + encodeURIComponent(key)))) return true;
    send(res, 401, {error: '관리자 키가 맞지 않아요. Vercel에 입력한 값과 같은지 확인해 주세요.'});
    return false;
}

export function allow(req, res, ...methods) {
    if (methods.includes(req.method)) return true;
    res.setHeader('Allow', methods.join(', '));
    send(res, 405, {error: '지원하지 않는 요청이에요.'});
    return false;
}

export function storeFailed(res, error) {
    console.error(error);
    send(res, 503, {error: error instanceof StoreError ? error.message : '저장소에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.'});
}

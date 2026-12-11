import {createHash, timingSafeEqual} from 'node:crypto';

export function send(res, status, payload) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(payload));
}

const digest = value => createHash('sha256').update(value).digest();

// COMMONER_ADMIN_KEY 환경 변수와 Authorization: Bearer 값을 비교합니다.
export function isAdmin(req, res) {
    const key = process.env.COMMONER_ADMIN_KEY ?? '';
    if (key.length < 32 || !/^[A-Za-z0-9_-]+$/.test(key)) {
        send(res, 500, {error: '서버에 관리자 키(COMMONER_ADMIN_KEY)가 설정되지 않았어요.'});
        return false;
    }
    const supplied = String(req.headers.authorization ?? '');
    if (timingSafeEqual(digest(supplied), digest('Bearer ' + key))) return true;
    send(res, 401, {error: '관리자 키를 확인해 주세요.'});
    return false;
}

export function allow(req, res, method) {
    if (req.method === method) return true;
    res.setHeader('Allow', method);
    send(res, 405, {error: '지원하지 않는 요청이에요.'});
    return false;
}

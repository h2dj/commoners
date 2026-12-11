// local/server.py의 submission()과 같은 규칙으로 저장 요청을 검사합니다.
export const AXES = ['x', 'y', 'z', 'w'];
export const CODES = [];
for (const a of '+-') for (const b of '+-') for (const c of '+-') for (const d of '+-') CODES.push(a + b + c + d);

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SCORES = new Set([-4, -2, 0, 2, 4]);

function sameKeys(object, keys) {
    const actual = Object.keys(object);
    return actual.length === keys.length && keys.every(key => Object.hasOwn(object, key));
}

export function isUuid(value) {
    return typeof value === 'string' && UUID_V4.test(value);
}

export function submission(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const withDevice = Object.hasOwn(data, 'device_id');
    if (!sameKeys(data, withDevice ? ['id', 'nickname', 'scores', 'device_id'] : ['id', 'nickname', 'scores'])) return null;
    if (!isUuid(data.id) || (withDevice && !isUuid(data.device_id))) return null;
    const scores = data.scores;
    if (!scores || typeof scores !== 'object' || Array.isArray(scores) || !sameKeys(scores, AXES)) return null;
    const values = AXES.map(axis => scores[axis]);
    if (values.some(value => !Number.isInteger(value) || !SCORES.has(value))) return null;
    if (typeof data.nickname !== 'string' || [...data.nickname].length > 40) return null;
    const nickname = data.nickname.trim();
    for (const char of nickname) {
        const code = char.codePointAt(0);
        if (code < 32 || (code >= 127 && code <= 159) || (code >= 0xd800 && code <= 0xdfff)) return null;
    }
    const code = values.map(value => (value >= 0 ? '+' : '-')).join('');
    return {id: data.id, device_id: withDevice ? data.device_id : null, nickname: nickname || null, code, x: values[0], y: values[1], z: values[2], w: values[3]};
}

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

// 필수 키는 모두 있고, 그 밖의 키는 선택 키만 허용
function keysOk(object, required, optional) {
    return required.every(key => Object.hasOwn(object, key))
        && Object.keys(object).every(key => required.includes(key) || optional.includes(key));
}

function hasControl(text, allowNewline = false) {
    for (const char of text) {
        const code = char.codePointAt(0);
        if ((code < 32 && !(allowNewline && code === 10)) || (code >= 127 && code <= 159) || (code >= 0xd800 && code <= 0xdfff)) return true;
    }
    return false;
}

export const TAG_MAX = 30;

// 행사 태그: 앞의 #과 모든 공백을 없애고 영문은 소문자로. 빈 값은 null, 잘못된 값은 undefined
export function normalizeTag(value) {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string' || value.length > 200) return undefined;
    const tag = value.normalize('NFC').replace(/\s+/g, '').replace(/^#+/, '').toLowerCase();
    if (!tag) return null;
    if ([...tag].length > TAG_MAX || hasControl(tag)) return undefined;
    return tag;
}

export function isUuid(value) {
    return typeof value === 'string' && UUID_V4.test(value);
}

export function submission(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const withDevice = Object.hasOwn(data, 'device_id');
    if (!keysOk(data, ['id', 'nickname', 'scores'], ['device_id', 'tag'])) return null;
    if (!isUuid(data.id) || (withDevice && !isUuid(data.device_id))) return null;
    const tag = normalizeTag(data.tag);
    if (tag === undefined) return null;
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
    return {id: data.id, device_id: withDevice ? data.device_id : null, tag, nickname: nickname || null, code, x: values[0], y: values[1], z: values[2], w: values[3]};
}

export const WISH_MAX = 200;

// {id, code, text, device_id?}: 글은 앞뒤 공백 제거 후 1~200자, 줄바꿈은 3개까지
export function wish(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const withDevice = Object.hasOwn(data, 'device_id');
    if (!keysOk(data, ['id', 'code', 'text'], ['device_id', 'tag'])) return null;
    if (!isUuid(data.id) || (withDevice && !isUuid(data.device_id))) return null;
    const tag = normalizeTag(data.tag);
    if (tag === undefined) return null;
    if (data.code !== null && !CODES.includes(data.code)) return null;
    if (typeof data.text !== 'string') return null;
    const text = data.text.replace(/\r\n?/g, '\n').trim().replace(/\n{3,}/g, '\n\n');
    const chars = [...text];
    if (chars.length < 1 || chars.length > WISH_MAX) return null;
    if ((text.match(/\n/g) ?? []).length > 3) return null;
    for (const char of chars) {
        const code = char.codePointAt(0);
        if ((code < 32 && code !== 10) || (code >= 127 && code <= 159) || (code >= 0xd800 && code <= 0xdfff)) return null;
    }
    return {id: data.id, code: data.code, text, tag, device_id: withDevice ? data.device_id : null};
}

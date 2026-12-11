import {allow, isAdmin, send} from '../../../lib/http.js';
import {deleteResult} from '../../../lib/store.js';
import {isUuid} from '../../../lib/validate.js';

export default async function handler(req, res) {
    if (!allow(req, res, 'DELETE')) return;
    const id = String(req.query?.id ?? '');
    if (!isUuid(id)) {
        send(res, 404, {error: '기록을 찾을 수 없어요.'});
        return;
    }
    if (!isAdmin(req, res)) return;
    try {
        await deleteResult(id);
        send(res, 200, {deleted: true});
    } catch (error) {
        console.error(error);
        send(res, 503, {error: '저장소에 연결하지 못했어요. 다시 시도해 주세요.'});
    }
}

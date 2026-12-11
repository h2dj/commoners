import {allow, isAdmin, send, storeFailed} from '../../../lib/http.js';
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
        storeFailed(res, error);
    }
}

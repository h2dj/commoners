import {allow, isAdmin, send, storeFailed} from '../../../lib/http.js';
import {deleteWish} from '../../../lib/store.js';
import {isUuid} from '../../../lib/validate.js';

// DELETE /api/admin/wishes/<id>: 공개 집계에 맞지 않는 글 삭제
export default async function handler(req, res) {
    if (!allow(req, res, 'DELETE')) return;
    const id = String(req.query?.id ?? '');
    if (!isUuid(id)) {
        send(res, 404, {error: '글을 찾을 수 없어요.'});
        return;
    }
    if (!isAdmin(req, res)) return;
    try {
        await deleteWish(id);
        send(res, 200, {deleted: true});
    } catch (error) {
        storeFailed(res, error);
    }
}

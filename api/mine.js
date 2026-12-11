import {allow, send, storeFailed} from '../lib/http.js';
import {chooseResult, deviceResults} from '../lib/store.js';
import {isUuid} from '../lib/validate.js';

// GET  /api/mine?device=<id>                      이 기기에서 저장한 결과와 현재 '나의 유형'
// POST /api/mine {device_id, result_id}           그중 하나를 '나의 유형'으로 선택
export default async function handler(req, res) {
    if (!allow(req, res, 'GET', 'POST')) return;
    try {
        if (req.method === 'GET') {
            const device = String(req.query?.device ?? '');
            if (!isUuid(device)) {
                send(res, 400, {error: '기기 번호를 확인해 주세요.'});
                return;
            }
            send(res, 200, await deviceResults(device));
            return;
        }
        const body = typeof req.body === 'string' ? JSON.parse(req.body || 'null') : req.body;
        if (!body || !isUuid(body.device_id) || !isUuid(body.result_id)) {
            send(res, 400, {error: '선택 요청을 확인해 주세요.'});
            return;
        }
        if (!(await chooseResult(body.device_id, body.result_id))) {
            send(res, 404, {error: '이 기기에서 저장한 결과를 찾지 못했어요. 새로고침 후 다시 골라 주세요.'});
            return;
        }
        send(res, 200, await deviceResults(body.device_id));
    } catch (error) {
        if (error instanceof SyntaxError) {
            send(res, 400, {error: '선택 요청을 확인해 주세요.'});
            return;
        }
        storeFailed(res, error);
    }
}

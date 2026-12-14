import {neon} from '@neondatabase/serverless';
import {CODES} from './validate.js';

export const PAGE_SIZE = 50;

// 화면에 그대로 보여 줘도 되는 설정 오류
export class StoreError extends Error {}

let database;
let ready;

// 테스트에서는 다른 Postgres 호환 DB로 바꿔 끼울 수 있습니다.
export function useDatabase(query) {
    database = query;
    ready = undefined;
}

function connect() {
    if (!database) {
        const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
        if (!url) throw new StoreError('데이터베이스가 연결되지 않았어요. Vercel Storage 탭에서 Neon을 프로젝트에 연결한 뒤 Redeploy 해 주세요.');
        const sql = neon(url);
        database = (text, params = []) => sql.query(text, params);
    }
    return database;
}

async function db() {
    const query = connect();
    ready ??= (async () => {
        await query(`CREATE TABLE IF NOT EXISTS results (
            id UUID PRIMARY KEY, nickname TEXT, code TEXT NOT NULL,
            x INTEGER NOT NULL, y INTEGER NOT NULL, z INTEGER NOT NULL, w INTEGER NOT NULL,
            saved_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`);
        await query('CREATE INDEX IF NOT EXISTS results_order ON results (saved_at DESC, id DESC)');
        // 한 기기(브라우저)에서 저장한 결과를 묶는 무작위 번호와, 그중 고른 '나의 유형'
        await query('ALTER TABLE results ADD COLUMN IF NOT EXISTS device_id UUID');
        await query('CREATE INDEX IF NOT EXISTS results_device ON results (device_id, saved_at)');
        await query(`CREATE TABLE IF NOT EXISTS choices (
            device_id UUID PRIMARY KEY,
            result_id UUID NOT NULL REFERENCES results (id) ON DELETE CASCADE,
            chosen_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`);
        // 결과 화면의 "빈고에서 이걸 하면 / 이게 있으면 좋겠다" 한 가지
        await query(`CREATE TABLE IF NOT EXISTS wishes (
            id UUID PRIMARY KEY, code TEXT, text TEXT NOT NULL, device_id UUID,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`);
        await query('CREATE INDEX IF NOT EXISTS wishes_order ON wishes (created_at DESC, id DESC)');
        // 행사 태그
        await query('ALTER TABLE results ADD COLUMN IF NOT EXISTS tag TEXT');
        await query('ALTER TABLE wishes ADD COLUMN IF NOT EXISTS tag TEXT');
        await query('CREATE INDEX IF NOT EXISTS results_tag ON results (tag)');
    })().catch(error => {
        ready = undefined;
        throw error;
    });
    await ready;
    return query;
}

// 새로 저장하면 true, 같은 ID가 이미 있으면 false
export async function insertResult(record) {
    const query = await db();
    const rows = await query(
        'INSERT INTO results (id, nickname, code, x, y, z, w, device_id, tag) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ' +
        'ON CONFLICT (id) DO NOTHING RETURNING id',
        [record.id, record.nickname, record.code, record.x, record.y, record.z, record.w, record.device_id, record.tag],
    );
    return rows.length > 0;
}

// 사람(기기)마다 하나의 결과: 고른 결과가 있으면 그것, 없으면 그 기기에서 처음 저장한 결과.
// 기기 번호 없이 저장된 결과는 각각 한 사람으로 셉니다.
const PICKS = `SELECT DISTINCT ON (COALESCE(r.device_id, r.id)) r.id, r.code, r.device_id, r.tag
    FROM results r LEFT JOIN choices c ON c.device_id = r.device_id
    ORDER BY COALESCE(r.device_id, r.id), (c.result_id = r.id) DESC NULLS LAST, r.saved_at, r.id`;

function tally(rows) {
    const counts = Object.fromEntries(CODES.map(code => [code, 0]));
    for (const row of rows) counts[row.code] = Number(row.n);
    return {total: Object.values(counts).reduce((sum, n) => sum + n, 0), counts};
}

// tag를 주면 그 행사 태그로 저장된 결과만 셉니다.
// 나의 유형(1인 1개)은 기기마다 고른 결과를 먼저 정한 뒤, 그 결과의 태그로 거릅니다.
export async function countResults(tag = null) {
    const query = await db();
    const where = tag ? ' WHERE tag = $1' : '';
    const params = tag ? [tag] : [];
    const all = tally(await query('SELECT code, COUNT(*) AS n FROM results' + where + ' GROUP BY code', params));
    const people = tally(await query(`SELECT code, COUNT(*) AS n FROM (${PICKS}) p${where} GROUP BY code`, params));
    return {...all, people};
}

// 공개 집계의 행사 선택 목록: 많이 쓴 태그 순
export async function listTags() {
    const query = await db();
    const rows = await query(
        'SELECT tag, COUNT(*) AS n FROM results WHERE tag IS NOT NULL GROUP BY tag ORDER BY n DESC, tag LIMIT 100',
    );
    return rows.map(row => ({tag: row.tag, count: Number(row.n)}));
}

// 이 기기에서 저장한 결과와 현재 '나의 유형'
export async function deviceResults(deviceId) {
    const query = await db();
    const rows = await query(
        'SELECT id, code, nickname, saved_at FROM results WHERE device_id = $1 ORDER BY saved_at, id LIMIT 50',
        [deviceId],
    );
    const pick = await query(`SELECT id FROM (${PICKS}) p WHERE device_id = $1`, [deviceId]);
    return {
        results: rows.map(row => ({...row, id: String(row.id), saved_at: new Date(row.saved_at).toISOString()})),
        chosen: pick.length ? String(pick[0].id) : null,
    };
}

// 이 기기에서 저장한 결과 중 하나를 '나의 유형'으로 고릅니다. 이 기기의 결과가 아니면 false
export async function chooseResult(deviceId, resultId) {
    const query = await db();
    const rows = await query(
        'INSERT INTO choices (device_id, result_id) SELECT device_id, id FROM results WHERE id = $2 AND device_id = $1 ' +
        'ON CONFLICT (device_id) DO UPDATE SET result_id = EXCLUDED.result_id, chosen_at = now() RETURNING result_id',
        [deviceId, resultId],
    );
    return rows.length > 0;
}

export async function deleteAllResults() {
    const query = await db();
    const [results] = await query('SELECT COUNT(*) AS n FROM results');
    const [wishes] = await query('SELECT COUNT(*) AS n FROM wishes');
    await query('TRUNCATE choices, results, wishes');
    return {deleted: Number(results.n), wishes: Number(wishes.n)};
}

export const WISH_LIMIT = 300;

// 새로 저장하면 true, 같은 ID가 이미 있으면 false
export async function insertWish(wish) {
    const query = await db();
    const rows = await query(
        'INSERT INTO wishes (id, code, text, device_id, tag) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING RETURNING id',
        [wish.id, wish.code, wish.text, wish.device_id, wish.tag],
    );
    return rows.length > 0;
}

// 공개용에는 id를 빼고 돌려줍니다.
export async function listWishes({withId = false, tag = null} = {}) {
    const query = await db();
    const where = tag ? ' WHERE tag = $1' : '';
    const params = tag ? [tag] : [];
    const [count] = await query('SELECT COUNT(*) AS n FROM wishes' + where, params);
    const rows = await query(
        'SELECT id, code, text, tag, created_at FROM wishes' + where +
        ` ORDER BY created_at DESC, id DESC LIMIT ${WISH_LIMIT}`, params,
    );
    return {
        total: Number(count.n),
        items: rows.map(row => ({
            ...(withId ? {id: String(row.id)} : {}),
            code: row.code, text: row.text, tag: row.tag, created_at: new Date(row.created_at).toISOString(),
        })),
    };
}

export async function deleteWish(id) {
    const query = await db();
    await query('DELETE FROM wishes WHERE id = $1', [id]);
}

export async function listResults(offset) {
    const query = await db();
    const {total, counts, people} = await countResults();
    const records = await query(
        'SELECT id, nickname, code, tag, x, y, z, w, saved_at FROM results ' +
        'ORDER BY saved_at DESC, id DESC LIMIT $1 OFFSET $2',
        [PAGE_SIZE, offset],
    );
    return {
        total,
        counts,
        people,
        records: records.map(row => ({...row, id: String(row.id), saved_at: new Date(row.saved_at).toISOString()})),
        page_size: PAGE_SIZE,
    };
}

export async function deleteResult(id) {
    const query = await db();
    await query('DELETE FROM results WHERE id = $1', [id]);
}

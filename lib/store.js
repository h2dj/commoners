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
        'INSERT INTO results (id, nickname, code, x, y, z, w) VALUES ($1, $2, $3, $4, $5, $6, $7) ' +
        'ON CONFLICT (id) DO NOTHING RETURNING id',
        [record.id, record.nickname, record.code, record.x, record.y, record.z, record.w],
    );
    return rows.length > 0;
}

export async function countResults() {
    const query = await db();
    const counts = Object.fromEntries(CODES.map(code => [code, 0]));
    for (const row of await query('SELECT code, COUNT(*) AS n FROM results GROUP BY code')) {
        counts[row.code] = Number(row.n);
    }
    return {total: Object.values(counts).reduce((sum, n) => sum + n, 0), counts};
}

export async function listResults(offset) {
    const query = await db();
    const {total, counts} = await countResults();
    const records = await query(
        'SELECT id, nickname, code, x, y, z, w, saved_at FROM results ' +
        'ORDER BY saved_at DESC, id DESC LIMIT $1 OFFSET $2',
        [PAGE_SIZE, offset],
    );
    return {
        total,
        counts,
        records: records.map(row => ({...row, id: String(row.id), saved_at: new Date(row.saved_at).toISOString()})),
        page_size: PAGE_SIZE,
    };
}

export async function deleteResult(id) {
    const query = await db();
    await query('DELETE FROM results WHERE id = $1', [id]);
}

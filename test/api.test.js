import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {start} from './devserver.js';

const KEY = 'k'.repeat(40);
process.env.COMMONER_ADMIN_KEY = KEY;
let app;
before(async () => { app = await start(); });
after(() => app.close());

const post = body => fetch(app.url + '/api/results', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
const admin = (path, method = 'GET', key = KEY) => fetch(app.url + path, {method, headers: {Authorization: 'Bearer ' + encodeURIComponent(key)}});
const scores = {x: 2, y: -4, z: 0, w: -2};

test('저장·중복·집계·삭제', async () => {
    const id = randomUUID();
    assert.equal((await post({id, nickname: '  빈고 ', scores})).status, 201);
    assert.equal((await post({id, nickname: '빈고', scores})).status, 200);
    assert.equal((await post({id: randomUUID(), nickname: '', scores: {x: -2, y: -2, z: -2, w: -2}})).status, 201);
    const data = await (await admin('/api/admin/results?offset=0')).json();
    assert.equal(data.total, 2);
    assert.equal(data.counts['+-+-'], 1);
    assert.equal(data.counts['----'], 1);
    assert.equal(data.counts['++++'], 0);
    const mine = data.records.find(r => r.id === id);
    assert.equal(mine.nickname, '빈고');
    assert.equal(mine.code, '+-+-');
    assert.ok(!Number.isNaN(Date.parse(mine.saved_at)));
    assert.equal(data.records.find(r => r.id !== id).nickname, null);
    assert.equal((await admin('/api/admin/results/' + id, 'DELETE')).status, 200);
    assert.equal((await (await admin('/api/admin/results')).json()).total, 1);
});

test('잘못된 저장 요청 거부', async () => {
    const bad = [
        {id: 'nope', nickname: '', scores},
        {id: randomUUID().toUpperCase(), nickname: '', scores},
        {id: randomUUID(), nickname: '', scores: {...scores, x: 3}},
        {id: randomUUID(), nickname: '', scores: {x: 2, y: 2, z: 2}},
        {id: randomUUID(), nickname: 'a'.repeat(41), scores},
        {id: randomUUID(), nickname: 'a\u0007', scores},
        {id: randomUUID(), nickname: '', scores, extra: 1},
    ];
    for (const body of bad) assert.equal((await post(body)).status, 400, JSON.stringify(body));
    const text = await fetch(app.url + '/api/results', {method: 'POST', headers: {'Content-Type': 'text/plain'}, body: '{}'});
    assert.equal(text.status, 415);
    assert.equal((await fetch(app.url + '/api/results')).status, 405);
});

test('관리자 키 확인', async () => {
    assert.equal((await admin('/api/admin/results', 'GET', 'wrong')).status, 401);
    assert.equal((await fetch(app.url + '/api/admin/results')).status, 401);
    assert.equal((await admin('/api/admin/results/' + randomUUID(), 'DELETE', 'wrong')).status, 401);
    assert.equal((await admin('/api/admin/results?offset=-1')).status, 400);
});

test('공개 집계는 건수만 돌려줌', async () => {
    const before = await (await fetch(app.url + '/api/stats')).json();
    assert.equal((await post({id: randomUUID(), nickname: '비공개', scores: {x: 4, y: 4, z: 4, w: 4}})).status, 201);
    const response = await fetch(app.url + '/api/stats');
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.deepEqual(Object.keys(data).sort(), ['counts', 'total']);
    assert.equal(data.total, before.total + 1);
    assert.equal(data.counts['++++'], before.counts['++++'] + 1);
    assert.equal(Object.keys(data.counts).length, 16);
    assert.ok(!JSON.stringify(data).includes('비공개'));
    assert.equal((await fetch(app.url + '/api/stats', {method: 'POST'})).status, 405);
});

test('관리자 키 설정 문제를 알려 줌', async () => {
    try {
        delete process.env.COMMONER_ADMIN_KEY;
        let r = await admin('/api/admin/results');
        assert.equal(r.status, 500);
        assert.match((await r.json()).error, /키가 없어요/);
        process.env.COMMONER_ADMIN_KEY = 'short';
        r = await admin('/api/admin/results', 'GET', 'short');
        assert.equal(r.status, 500);
        assert.match((await r.json()).error, /너무 짧아요/);
        process.env.COMMONER_ADMIN_KEY = '  빈고커머너관리자비밀번호2026 \n';
        assert.equal((await admin('/api/admin/results', 'GET', '빈고커머너관리자비밀번호2026')).status, 200);
        r = await admin('/api/admin/results', 'GET', '빈고커머너관리자비밀번호2025');
        assert.equal(r.status, 401);
        assert.match((await r.json()).error, /맞지 않아요/);
    } finally {
        process.env.COMMONER_ADMIN_KEY = KEY;
    }
});

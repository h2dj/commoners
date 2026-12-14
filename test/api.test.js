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
    assert.deepEqual(Object.keys(data).sort(), ['counts', 'people', 'tag', 'tags', 'total', 'wishes']);
    assert.deepEqual(Object.keys(data.people).sort(), ['counts', 'total']);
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

const get = path => fetch(app.url + path).then(async r => ({status: r.status, body: await r.json()}));
const choose = body => fetch(app.url + '/api/mine', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
const all = (code) => ({x: code[0] === '+' ? 2 : -2, y: code[1] === '+' ? 2 : -2, z: code[2] === '+' ? 2 : -2, w: code[3] === '+' ? 2 : -2});

test('한 기기 여러 결과 중 나의 유형 선택', async () => {
    const device = randomUUID(), other = randomUUID();
    const [a, b, c] = [randomUUID(), randomUUID(), randomUUID()];
    const before = (await get('/api/stats')).body;
    assert.equal((await post({id: a, nickname: '', scores: all('++++'), device_id: device})).status, 201);
    assert.equal((await post({id: b, nickname: '', scores: all('----'), device_id: device})).status, 201);
    assert.equal((await post({id: c, nickname: '', scores: all('-+-+'), device_id: other})).status, 201);
    assert.equal((await post({id: randomUUID(), nickname: '', scores, device_id: 'bad'})).status, 400);

    let mine = (await get('/api/mine?device=' + device)).body;
    assert.deepEqual(mine.results.map(r => r.id), [a, b]);
    assert.equal(mine.chosen, a, '고르기 전에는 처음 저장한 결과');
    let stats = (await get('/api/stats')).body;
    assert.equal(stats.total, before.total + 3);
    assert.equal(stats.people.total, before.people.total + 2);
    assert.equal(stats.people.counts['++++'], before.people.counts['++++'] + 1);
    assert.equal(stats.people.counts['----'], before.people.counts['----']);

    assert.equal((await choose({device_id: device, result_id: b})).status, 200);
    mine = (await get('/api/mine?device=' + device)).body;
    assert.equal(mine.chosen, b);
    stats = (await get('/api/stats')).body;
    assert.equal(stats.people.total, before.people.total + 2);
    assert.equal(stats.people.counts['----'], before.people.counts['----'] + 1);
    assert.equal(stats.people.counts['++++'], before.people.counts['++++']);

    // 다른 기기의 결과는 고를 수 없음
    assert.equal((await choose({device_id: device, result_id: c})).status, 404);
    assert.equal((await choose({device_id: device, result_id: 'x'})).status, 400);
    // 고른 결과를 운영진이 지우면 남은 첫 결과로 돌아감
    assert.equal((await admin('/api/admin/results/' + b, 'DELETE')).status, 200);
    assert.equal((await get('/api/mine?device=' + device)).body.chosen, a);
});

test('전체 초기화', async () => {
    await sendWish({id: randomUUID(), code: '++++', text: '초기화 전 글'});
    await post({id: randomUUID(), nickname: '', scores, device_id: randomUUID()});
    assert.equal((await admin('/api/admin/results', 'DELETE', 'wrong')).status, 401);
    assert.equal((await admin('/api/admin/results', 'DELETE')).status, 400);
    const r = await admin('/api/admin/results?confirm=all', 'DELETE');
    assert.equal(r.status, 200);
    assert.ok((await r.json()).deleted > 0);
    assert.equal((await get('/api/stats')).body.wishes.total, 0);
    const stats = (await get('/api/stats')).body;
    assert.equal(stats.total, 0);
    assert.equal(stats.people.total, 0);
});

const sendWish = body => fetch(app.url + '/api/wishes', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});

test('빈고에 바라는 한 가지', async () => {
    const id = randomUUID();
    assert.equal((await sendWish({id, code: '+-+-', text: '  함께 쓰는 공구함이 있으면 좋겠어요\r\n\n\n\n정말로  ', device_id: randomUUID()})).status, 201);
    assert.equal((await sendWish({id, code: '+-+-', text: '다시 보냄'})).status, 200);
    assert.equal((await sendWish({id: randomUUID(), code: null, text: '<b>유형 없이</b>'})).status, 201);
    const bad = [
        {id: randomUUID(), code: '+-+-', text: '   '},
        {id: randomUUID(), code: '+-+-', text: 'a'.repeat(201)},
        {id: randomUUID(), code: 'xxxx', text: '좋아요'},
        {id: 'nope', code: '+-+-', text: '좋아요'},
        {id: randomUUID(), code: '+-+-', text: '1\n2\n3\n4\n5'},
        {id: randomUUID(), code: '+-+-', text: '벨\u0007'},
        {id: randomUUID(), code: '+-+-', text: '좋아요', extra: 1},
    ];
    for (const body of bad) assert.equal((await sendWish(body)).status, 400, JSON.stringify(body));
    assert.equal((await sendWish({id: randomUUID(), code: '+-+-', text: '가'.repeat(200)})).status, 201);

    const pub = (await get('/api/stats')).body.wishes;
    const mine = pub.items.find(w => w.text.startsWith('함께 쓰는'));
    assert.equal(mine.text, '함께 쓰는 공구함이 있으면 좋겠어요\n\n정말로');
    assert.equal(mine.code, '+-+-');
    assert.ok(!('id' in mine), '공개 목록에는 id 없음');
    assert.ok(pub.items.some(w => w.text === '<b>유형 없이</b>' && w.code === null));
    assert.ok(!pub.items.some(w => w.text === '다시 보냄'));

    const list = await (await admin('/api/admin/results')).json();
    const target = list.wishes.items.find(w => w.text.startsWith('함께 쓰는'));
    assert.equal(target.id, id);
    assert.equal((await admin('/api/admin/wishes/' + id, 'DELETE', 'wrong')).status, 401);
    assert.equal((await admin('/api/admin/wishes/' + id, 'DELETE')).status, 200);
    assert.ok(!(await get('/api/stats')).body.wishes.items.some(w => w.text.startsWith('함께 쓰는')));
});

test('행사 태그별 분포', async () => {
    const tagged = (code, tag, device = randomUUID()) => post({id: randomUUID(), nickname: '', scores: all(code), device_id: device, tag});
    assert.equal((await tagged('++++', ' #빈고 송년회 ')).status, 201);
    assert.equal((await tagged('++++', '빈고송년회')).status, 201);
    assert.equal((await tagged('----', '#빈고송년회')).status, 201);
    assert.equal((await tagged('----', 'Other-Event')).status, 201);
    assert.equal((await tagged('-+-+', '')).status, 201);
    // 같은 기기에서 두 번: 나의 유형은 하나
    const device = randomUUID();
    await tagged('+-+-', '빈고송년회', device);
    await tagged('-+-+', '빈고송년회', device);
    assert.equal((await post({id: randomUUID(), nickname: '', scores, tag: '가'.repeat(31)})).status, 400);
    assert.equal((await post({id: randomUUID(), nickname: '', scores, tag: 5})).status, 400);
    assert.equal((await post({id: randomUUID(), nickname: '', scores, tag: 'a\u0007'})).status, 400);

    const event = (await get('/api/stats?tag=' + encodeURIComponent('#빈고 송년회'))).body;
    assert.equal(event.tag, '빈고송년회');
    assert.equal(event.total, 5);
    assert.equal(event.counts['++++'], 2);
    assert.equal(event.counts['----'], 1);
    assert.equal(event.people.total, 4);
    assert.equal(event.people.counts['+-+-'], 1, '고르지 않으면 처음 결과');
    assert.equal(event.people.counts['-+-+'], 0);
    const other = (await get('/api/stats?tag=other-event')).body;
    assert.equal(other.total, 1);
    const tags = (await get('/api/stats')).body.tags;
    assert.deepEqual(tags.find(t => t.tag === '빈고송년회'), {tag: '빈고송년회', count: 5});
    assert.ok(tags.some(t => t.tag === 'other-event'));
    assert.ok(!tags.some(t => t.tag === '' || t.tag === null));
    assert.equal((await get('/api/stats?tag=' + '가'.repeat(31))).status, 400);

    // 바라는 글도 태그별로
    assert.equal((await sendWish({id: randomUUID(), code: '++++', text: '송년회 바람', tag: '빈고송년회'})).status, 201);
    assert.equal((await sendWish({id: randomUUID(), code: '++++', text: '다른 행사 바람', tag: 'other-event'})).status, 201);
    const wishes = (await get('/api/stats?tag=빈고송년회')).body.wishes;
    assert.deepEqual(wishes.items.map(w => w.text), ['송년회 바람']);
    assert.equal(wishes.items[0].tag, '빈고송년회');
    // 운영진 기록에 태그 표시
    const records = (await (await admin('/api/admin/results')).json()).records;
    assert.ok(records.some(r => r.tag === 'other-event'));
});

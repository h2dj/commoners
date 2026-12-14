'use strict';

const byId = id => document.getElementById(id);
const statusLine = byId('status');
let key = '';
let offset = 0;
let pageSize = 50;
let types;
let busy = false;

async function request(path, method = 'GET') {
    const response = await fetch(path, {
        method,
        headers: {Authorization: 'Bearer ' + encodeURIComponent(key)},
        signal: AbortSignal.timeout(12000),
    });
    const data = await response.json().catch(() => null);
    if (response.status === 401 || response.status === 500) endSession();
    if (!response.ok) {
        throw new Error(data?.error || '서버 요청에 실패했어요(' + response.status + '). 잠시 후 다시 시도해 주세요.');
    }
    if (!data) throw new Error('서버 응답을 읽지 못했어요. 다시 시도해 주세요.');
    return data;
}

function endSession() {
    key = '';
    offset = 0;
    byId('dashboard').hidden = true;
    byId('login').hidden = false;
    byId('key').value = '';
    for (const id of ['counts', 'records', 'total', 'range', 'wishes', 'wish-total']) byId(id).replaceChildren();
    statusLine.textContent = '';
}

async function run(action) {
    if (busy) return;
    busy = true;
    byId('logout').disabled = true;
    statusLine.textContent = '처리 중…';
    try {
        statusLine.dataset.keep = '';
        await action();
        statusLine.textContent = statusLine.dataset.keep;
    } catch (error) {
        statusLine.textContent = error.name === 'TimeoutError'
            ? '서버 응답이 늦어요. 다시 시도해 주세요.' : error.message || '요청을 확인해 주세요.';
    } finally {
        busy = false;
        byId('logout').disabled = false;
    }
}

async function load(start = offset) {
    if (!types) {
        const response = await fetch('/types.json');
        if (!response.ok) throw new Error('유형 목록을 불러오지 못했어요.');
        types = await response.json();
    }
    const data = await request('/api/admin/results?offset=' + start);
    pageSize = data.page_size;
    if (start > 0 && start >= data.total) {
        await load(Math.max(0, Math.floor((data.total - 1) / pageSize) * pageSize));
        return;
    }
    offset = start;
    byId('total').textContent = '저장된 결과 ' + data.total + '건 · 나의 유형 기준 ' + (data.people?.total ?? '-') + '명(한 기기를 한 사람으로 셈)';
    byId('counts').replaceChildren(...Object.entries(types).map(([code, name]) => {
        const item = document.createElement('li');
        const bar = document.createElement('meter');
        const count = data.counts[code];
        const percent = data.total ? (count / data.total * 100).toFixed(1) : '0';
        bar.max = Math.max(1, data.total);
        bar.value = count;
        bar.setAttribute('aria-hidden', 'true');
        item.append(name + ' · ' + count + '건 (' + percent + '%)', bar);
        return item;
    }));
    byId('records').replaceChildren(...data.records.map(record => {
        const row = document.createElement('tr');
        const date = new Date(record.saved_at).toLocaleString('ko-KR', {timeZone: 'Asia/Seoul'});
        const values = [date, record.nickname ?? '익명', record.tag ? '#' + record.tag : '-', types[record.code], record.x, record.y, record.z, record.w];
        for (const value of values) row.insertCell().textContent = value;
        const button = document.createElement('button');
        button.textContent = '삭제';
        button.addEventListener('click', () => run(async () => {
            if (!confirm('이 기록을 집계에서 삭제할까요?')) return;
            await request('/api/admin/results/' + record.id, 'DELETE');
            button.disabled = true;
            await load();
        }));
        row.insertCell().append(button);
        return row;
    }));
    const wishes = data.wishes ?? {total: 0, items: []};
    byId('wish-total').textContent = '모두 ' + wishes.total + '개' + (wishes.total > wishes.items.length ? ' (최근 ' + wishes.items.length + '개 표시)' : '');
    byId('wishes').replaceChildren(...wishes.items.map(item => {
        const row = document.createElement('tr');
        const date = new Date(item.created_at).toLocaleString('ko-KR', {timeZone: 'Asia/Seoul'});
        row.insertCell().textContent = date;
        row.insertCell().textContent = item.tag ? '#' + item.tag : '-';
        row.insertCell().textContent = item.code ? types[item.code] : '-';
        const text = row.insertCell();
        text.className = 'wish-text';
        text.textContent = item.text;
        const button = document.createElement('button');
        button.textContent = '삭제';
        button.addEventListener('click', () => run(async () => {
            if (!confirm('이 글을 공개 집계에서 삭제할까요?')) return;
            await request('/api/admin/wishes/' + item.id, 'DELETE');
            button.disabled = true;
            await load();
        }));
        row.insertCell().append(button);
        return row;
    }));
    byId('range').textContent = data.total
        ? (offset + 1) + '–' + (offset + data.records.length) + ' / ' + data.total : '기록 없음';
    byId('back').disabled = offset === 0;
    byId('forward').disabled = offset + pageSize >= data.total;
    byId('login').hidden = true;
    byId('dashboard').hidden = false;
}

byId('login').addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
        key = byId('key').value.trim();
        byId('key').value = '';
        await load(0);
    });
});
byId('refresh').addEventListener('click', () => run(() => load(0)));
byId('back').addEventListener('click', () => run(() => load(offset - pageSize)));
byId('forward').addEventListener('click', () => run(() => load(offset + pageSize)));
byId('logout').addEventListener('click', endSession);
byId('reset').addEventListener('click', () => run(async () => {
    const typed = prompt('모든 저장 기록, 나의 유형 선택, 빈고에게 바라는 글을 삭제합니다. 되돌릴 수 없어요.\n계속하려면 "초기화"라고 입력해 주세요.');
    if (typed === null) return;
    if (typed.trim() !== '초기화') throw new Error('"초기화"를 정확히 입력해야 삭제돼요. 아무것도 지우지 않았어요.');
    const data = await request('/api/admin/results?confirm=all', 'DELETE');
    await load(0);
    statusLine.dataset.keep = '기록 ' + data.deleted + '건과 바라는 글 ' + (data.wishes ?? 0) + '개를 모두 삭제했어요.';
}));

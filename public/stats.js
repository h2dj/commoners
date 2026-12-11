'use strict';

const byId = id => document.getElementById(id);
const AXES = [['자율', '조율'], ['만들기', '돌보기'], ['깊이', '넓이'], ['관계', '기반']];
let types;
let busy = false;

const percent = (n, total) => (total ? Math.round(n / total * 1000) / 10 : 0);

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function render({total, counts}) {
    byId('total').replaceChildren('저장된 결과 ', el('b', '', String(total)), '건');
    const max = Math.max(0, ...Object.values(counts));
    byId('types').replaceChildren(...Object.entries(types).map(([code, name]) => {
        const n = counts[code] ?? 0;
        const item = el('li', n > 0 && n === max ? 'top' : '');
        const label = AXES.map((pair, i) => pair[code[i] === '+' ? 0 : 1]).join(' · ');
        const title = el('div', 'name');
        title.append(el('span', '', name), el('span', '', n + '건 · ' + percent(n, total) + '%'));
        const bar = el('div', 'bar');
        const fill = el('i');
        fill.style.width = (max ? n / max * 100 : 0) + '%';
        bar.append(fill);
        bar.setAttribute('aria-hidden', 'true');
        item.append(title, el('div', 'sub', label), bar);
        return item;
    }));
    byId('axes').replaceChildren(...AXES.map(([a, b], i) => {
        let front = 0;
        for (const [code, n] of Object.entries(counts)) if (code[i] === '+') front += n;
        const back = total - front;
        const wrap = el('div');
        const pair = el('div', 'pair');
        pair.append(el('span', '', a + ' ' + percent(front, total) + '%'), el('span', '', percent(back, total) + '% ' + b));
        const split = el('div', 'split');
        const left = el('i'), right = el('i');
        left.style.width = (total ? front / total * 100 : 50) + '%';
        right.style.width = (total ? back / total * 100 : 50) + '%';
        split.append(left, right);
        split.setAttribute('role', 'img');
        split.setAttribute('aria-label', `${a} ${front}건, ${b} ${back}건`);
        wrap.append(pair, split);
        return wrap;
    }));
    if (!total) byId('status').textContent = '아직 저장된 결과가 없어요. 검사를 마치고 "공동 집계에 저장"을 누르면 여기에 모여요.';
}

async function load() {
    if (busy) return;
    busy = true;
    byId('refresh').disabled = true;
    try {
        if (!types) {
            const response = await fetch('/types.json');
            if (!response.ok) throw new Error('유형 목록을 불러오지 못했어요.');
            types = await response.json();
        }
        const response = await fetch('/api/stats', {signal: AbortSignal.timeout(12000)});
        const data = await response.json().catch(() => null);
        if (!response.ok || !data) throw new Error(data?.error || '집계를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
        byId('status').textContent = '';
        render(data);
        byId('updated').textContent = '마지막 갱신 ' + new Date().toLocaleTimeString('ko-KR');
    } catch (error) {
        byId('status').textContent = error.name === 'TimeoutError' ? '서버 응답이 늦어요. 잠시 후 다시 시도해요.' : error.message;
    } finally {
        busy = false;
        byId('refresh').disabled = false;
    }
}

byId('refresh').addEventListener('click', load);
setInterval(() => { if (!document.hidden) load(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
load();

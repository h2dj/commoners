'use strict';

const byId = id => document.getElementById(id);
const AXES = [['자율', '조율'], ['만들기', '돌보기'], ['깊이', '넓이'], ['관계', '기반']];
let types;
let busy = false;
let lastOpened = null;
let latest;
let view = 'people';
let tag = new URLSearchParams(location.search).get('tag') ?? '';
const UNITS = {people: '명', all: '건'};
const NOTES = {
    people: '한 사람(기기)마다 고른 "나의 유형" 하나만 셉니다. 여러 번 검사하고 고르지 않았다면 처음 저장한 결과로 셉니다.',
    all: '저장된 검사 결과를 모두 셉니다. 한 사람이 여러 번 저장하면 여러 건으로 들어가요.',
};

const percent = (n, total) => (total ? Math.round(n / total * 1000) / 10 : 0);

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function render() {
    const data = view === 'people' ? latest.people : latest;
    const {total, counts} = data;
    const unit = UNITS[view];
    byId('tab-note').textContent = NOTES[view];
    byId('total').replaceChildren(view === 'people' ? '참여한 사람 ' : '저장된 결과 ', el('b', '', String(total)), unit);
    const max = Math.max(0, ...Object.values(counts));
    const focused = document.activeElement?.closest?.('#types button')?.dataset.code;
    byId('types').replaceChildren(...Object.entries(types).map(([code, name]) => {
        const n = counts[code] ?? 0;
        const item = el('li', n > 0 && n === max ? 'top' : '');
        const label = AXES.map((pair, i) => pair[code[i] === '+' ? 0 : 1]).join(' · ');
        const title = el('div', 'name');
        title.append(el('span', '', name), el('span', '', n + unit + ' · ' + percent(n, total) + '%'));
        const bar = el('div', 'bar');
        const fill = el('i');
        fill.style.width = (max ? n / max * 100 : 0) + '%';
        bar.append(fill);
        bar.setAttribute('aria-hidden', 'true');
        // 누르면 참가자 화면과 같은 유형 설명 창(types.js)
        const button = el('button', 'type-card');
        button.type = 'button';
        button.dataset.code = code;
        button.setAttribute('aria-haspopup', 'dialog');
        button.addEventListener('click', () => { lastOpened = code; showType(code, null); });
        button.append(title, el('div', 'sub', label), bar);
        item.append(button);
        return item;
    }));
    if (focused) byId('types').querySelector(`[data-code="${focused}"]`)?.focus();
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
        split.setAttribute('aria-label', `${a} ${front}${unit}, ${b} ${back}${unit}`);
        wrap.append(pair, split);
        return wrap;
    }));
    byId('status').textContent = total ? '' : '아직 저장된 결과가 없어요. 검사를 마치고 "공동 집계에 저장"을 누르면 여기에 모여요.';
}

function renderWishes(wishes) {
    if (!wishes) return;
    byId('wish-total').textContent = wishes.total + '개' + (wishes.total > wishes.items.length ? ' · 최근 ' + wishes.items.length + '개 표시' : '');
    if (!wishes.items.length) {
        byId('wish-cards').replaceChildren(el('li', 'empty', '아직 적힌 바람이 없어요. 검사 결과 화면에서 한 가지를 적어 주세요.'));
        return;
    }
    byId('wish-cards').replaceChildren(...wishes.items.map(item => {
        const card = el('li');
        const foot = el('footer');
        foot.append(
            el('span', '', item.code && types[item.code] ? types[item.code] : '커머너'),
            el('time', '', new Date(item.created_at).toLocaleTimeString('ko-KR', {hour: 'numeric', minute: '2-digit'})),
        );
        foot.lastChild.dateTime = item.created_at;
        card.append(el('p', '', item.text), foot);
        return card;
    }));
}

function renderTags(tags) {
    const select = byId('tag-select');
    const list = tag && !tags.some(t => t.tag === tag) ? [{tag, count: 0}, ...tags] : tags;
    select.replaceChildren(new Option('모든 행사', ''), ...list.map(t => new Option('#' + t.tag + ' (' + t.count + ')', t.tag)));
    select.value = tag;
    byId('title').textContent = tag ? '#' + tag + ' 커머너 분포' : '우리 행사의 커머너 분포';
    document.title = (tag ? '#' + tag + ' · ' : '') + '커머너 16유형 | 참가자 유형 분포';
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
        const response = await fetch('/api/stats' + (tag ? '?tag=' + encodeURIComponent(tag) : ''), {signal: AbortSignal.timeout(12000)});
        const data = await response.json().catch(() => null);
        if (!response.ok || !data) throw new Error(data?.error || '집계를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
        latest = data;
        tag = data.tag ?? '';
        renderTags(data.tags ?? []);
        render();
        renderWishes(data.wishes);
        byId('updated').textContent = '마지막 갱신 ' + new Date().toLocaleTimeString('ko-KR');
    } catch (error) {
        byId('status').textContent = error.name === 'TimeoutError' ? '서버 응답이 늦어요. 잠시 후 다시 시도해요.' : error.message;
    } finally {
        busy = false;
        byId('refresh').disabled = false;
    }
}

byId('refresh').addEventListener('click', load);
// 자동 갱신으로 카드가 새로 그려져도, 설명 창을 닫으면 누른 카드로 초점을 돌려 줍니다.
typeDialog().addEventListener('close', () => {
    if (lastOpened) byId('types').querySelector(`[data-code="${lastOpened}"]`)?.focus();
});
byId('tag-select').addEventListener('change', event => {
    tag = event.target.value;
    const url = new URL(location.href);
    if (tag) url.searchParams.set('tag', tag);
    else url.searchParams.delete('tag');
    history.replaceState(null, '', url);
    load();
});

const tabs = [byId('tab-people'), byId('tab-all')];
function select(tab) {
    view = tab === tabs[0] ? 'people' : 'all';
    for (const t of tabs) {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
    }
    byId('board').setAttribute('aria-labelledby', tab.id);
    if (latest) render();
}
tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        const next = tabs[(i + 1) % tabs.length];
        select(next);
        next.focus();
    });
});
setInterval(() => { if (!document.hidden) load(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
load();

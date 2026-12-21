'use strict';

const saveForm = document.getElementById('save-result');
const saveName = document.getElementById('nickname');
const saveButton = document.getElementById('save-button');
const saveStatus = document.getElementById('save-status');
const DEVICE_KEY = 'commoner-device-id';
const TAG_KEY = 'commoner-event-tag';
const LAST_KEY = 'commoner-last-result';
const tagInput = document.getElementById('event-tag');

// 행사 태그: 주소의 ?tag= 값을 먼저 쓰고, 없으면 이 기기에서 마지막에 쓴 태그를 채워 둡니다.
const tagFromUrl = new URLSearchParams(location.search).get('tag');
function rememberTag(tag) {
    try {
        if (tag) localStorage.setItem(TAG_KEY, tag);
        else localStorage.removeItem(TAG_KEY);
    } catch {}
}
function initialTag() {
    if (tagFromUrl) {
        rememberTag(tagFromUrl.trim());
        return tagFromUrl.trim();
    }
    try {
        return localStorage.getItem(TAG_KEY) ?? '';
    } catch {
        return '';
    }
}
// 서버와 같은 규칙: 앞의 #과 공백을 없애고 영문은 소문자로
const eventTag = () => tagInput.value.normalize('NFC').replace(/\s+/g, '').replace(/^#+/, '').toLowerCase();
let currentResult;

// 같은 기기(브라우저)에서 저장한 결과를 묶기 위한 무작위 번호. 개인 정보와 연결하지 않습니다.
function deviceId(create) {
    try {
        let id = localStorage.getItem(DEVICE_KEY);
        if (!id && create) {
            id = crypto.randomUUID();
            localStorage.setItem(DEVICE_KEY, id);
        }
        return id;
    } catch {
        return null;
    }
}

function prepareSave(scores) {
    currentResult = {scores};
    saveForm.reset();
    tagInput.value = initialTag();
    tagInput.disabled = false;
    saveName.disabled = false;
    saveButton.disabled = false;
    saveStatus.textContent = '';
    renderMine(null);
    prepareWish(scores);
    rememberResult(scores);
}

// ── 다시 온 사람에게 공개 통계 링크 ──────────────────────────
// 검사를 마치면 이 기기에 마지막 유형만 기억해 두고, 다음에 첫 화면에서 보여 줍니다.
function rememberResult(scores) {
    const code = ['x', 'y', 'z', 'w'].map(axis => (scores[axis] >= 0 ? '+' : '-')).join('');
    try {
        localStorage.setItem(LAST_KEY, JSON.stringify({code, at: new Date().toISOString()}));
    } catch {}
    renderReturning();
}

function renderReturning() {
    const box = document.getElementById('returning');
    let last = null;
    try {
        last = JSON.parse(localStorage.getItem(LAST_KEY) ?? 'null');
    } catch {}
    const type = last && typeof TYPES === 'object' && TYPES[last.code];
    box.hidden = !type;
    if (!type) {
        box.replaceChildren();
        return;
    }
    let tag = tagFromUrl ?? '';
    try {
        tag ||= localStorage.getItem(TAG_KEY) ?? '';
    } catch {}
    tag = tag.normalize('NFC').replace(/\s+/g, '').replace(/^#+/, '').toLowerCase();
    const heading = document.createElement('h2');
    heading.textContent = '다시 오셨네요! 모두의 분포를 확인해 보세요';
    const when = new Date(last.at);
    const text = document.createElement('p');
    text.className = 'muted';
    text.append('지난 결과: ');
    const mine = document.createElement('b');
    mine.textContent = type.icon + ' ' + type.name;
    text.append(mine, Number.isNaN(when.getTime()) ? '' : ' (' + when.toLocaleDateString('ko-KR', {month: 'long', day: 'numeric'}) + ')');
    const actions = document.createElement('div');
    actions.className = 'actions';
    const link = (href, label, alt) => {
        const a = document.createElement('a');
        a.className = 'btn' + (alt ? ' alt' : '');
        a.href = href;
        a.textContent = label;
        return a;
    };
    if (tag) actions.append(link('/stats?tag=' + encodeURIComponent(tag), '#' + tag + ' 분포 보기 →'));
    actions.append(link('/stats', tag ? '전체 공개 통계' : '공개 통계 보기 →', Boolean(tag)));
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'btn alt';
    again.textContent = '내 유형 설명';
    again.addEventListener('click', () => showType(last.code, last.code));
    actions.append(again);
    box.replaceChildren(heading, text, actions);
}

saveForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const result = currentResult;
    if (!result || saveButton.disabled) return;
    saveButton.disabled = true;
    saveName.disabled = true;
    tagInput.disabled = true;
    saveStatus.textContent = '저장 중…';
    try {
        result.id ??= crypto.randomUUID();
        const body = {id: result.id, scores: result.scores, nickname: saveName.value.trim()};
        result.tag = eventTag();
        if (result.tag) body.tag = result.tag;
        const device = deviceId(true);
        if (device) body.device_id = device;
        const response = await fetch('/api/results', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(12000),
        });
        const data = await response.json();
        if (!response.ok || !data.saved) throw new Error(data.error);
        if (result === currentResult) {
            result.saved = true;
            rememberTag(result.tag);
            const link = document.createElement('a');
            link.href = '/stats' + (result.tag ? '?tag=' + encodeURIComponent(result.tag) : '');
            link.textContent = result.tag ? '#' + result.tag + ' 참가자 분포 보기 →' : '모두의 분포 보기 →';
            link.className = 'inline-link';
            saveStatus.replaceChildren('행사 집계에 저장했어요. ', link);
            loadMine();
        }
    } catch (error) {
        if (result !== currentResult) return;
        saveName.disabled = false;
        saveButton.disabled = false;
        tagInput.disabled = false;
        saveStatus.textContent = error instanceof Error && error.message.includes('확인해')
            ? error.message : '저장을 확인하지 못했어요. 같은 화면에서 다시 눌러 주세요.';
    }
});

// ── 나의 유형 고르기 ─────────────────────────────────────────
let mine = null;

function typeLabel(code) {
    const t = typeof TYPES === 'object' && TYPES[code];
    return t ? t.icon + ' ' + t.name : code;
}

async function loadMine() {
    const device = deviceId(false);
    if (!device) return;
    try {
        const response = await fetch('/api/mine?device=' + device, {signal: AbortSignal.timeout(12000)});
        if (!response.ok) return;
        renderMine(await response.json());
    } catch {
        // 고르기 안내는 보조 기능이라 실패해도 조용히 넘어갑니다.
    }
}

function renderMine(data) {
    if (data) mine = data;
    document.querySelectorAll('.mine-box').forEach((box, boxIndex) => {
        const onResult = box.dataset.where === 'result';
        const visible = mine && mine.results.length >= 2 && (!onResult || currentResult?.saved);
        box.hidden = !visible;
        if (!visible) {
            box.replaceChildren();
            return;
        }
        const heading = document.createElement('h3');
        heading.textContent = '나의 유형 고르기';
        const intro = document.createElement('p');
        intro.className = 'fine';
        intro.textContent = '이 기기에서 저장한 결과가 ' + mine.results.length + '개예요. 지금의 나를 가장 잘 나타내는 유형 하나를 골라 주세요. ' +
            '고른 유형이 "나의 유형" 분포에 한 사람으로 집계돼요. 고르지 않으면 처음 저장한 결과로 집계해요.';
        const form = document.createElement('form');
        const list = document.createElement('fieldset');
        list.className = 'mine-list';
        const legend = document.createElement('legend');
        legend.className = 'sr-only';
        legend.textContent = '저장한 결과';
        list.append(legend);
        for (const record of mine.results) {
            const label = document.createElement('label');
            label.className = 'mine-option';
            const radio = document.createElement('input');
            radio.type = 'radio';
            radio.name = 'mine-' + boxIndex;
            radio.value = record.id;
            radio.checked = record.id === mine.chosen;
            const text = document.createElement('span');
            const title = document.createElement('b');
            title.textContent = typeLabel(record.code);
            const meta = document.createElement('small');
            const when = new Date(record.saved_at).toLocaleString('ko-KR', {month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit'});
            meta.textContent = [when, record.nickname, onResult && record.id === currentResult?.id ? '방금 저장' : '', record.id === mine.chosen ? '현재 나의 유형' : '']
                .filter(Boolean).join(' · ');
            text.append(title, meta);
            label.append(radio, text);
            list.append(label);
        }
        const button = document.createElement('button');
        button.className = 'btn';
        button.textContent = '이 유형을 나의 유형으로';
        const status = document.createElement('p');
        status.className = 'fine';
        status.setAttribute('role', 'status');
        form.append(list, button, status);
        form.addEventListener('submit', async event => {
            event.preventDefault();
            const picked = form.querySelector('input:checked');
            if (!picked) return;
            button.disabled = true;
            status.textContent = '저장 중…';
            try {
                const response = await fetch('/api/mine', {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({device_id: deviceId(false), result_id: picked.value}),
                    signal: AbortSignal.timeout(12000),
                });
                const data = await response.json();
                if (!response.ok) throw new Error(data.error);
                renderMine(data);
                const record = data.results.find(r => r.id === data.chosen);
                document.querySelectorAll('.mine-box [role=status]').forEach(node => {
                    node.textContent = '나의 유형을 ' + typeLabel(record.code) + '(으)로 정했어요.';
                });
            } catch (error) {
                button.disabled = false;
                status.textContent = error.message || '선택을 저장하지 못했어요. 다시 눌러 주세요.';
            }
        });
        box.replaceChildren(heading, intro, form);
    });
}

loadMine();
renderReturning();

// ── 빈고에게 바라는 한 가지 ─────────────────────────────────
const wishForm = document.getElementById('wish-form');
const wishText = document.getElementById('wish-text');
const wishButton = document.getElementById('wish-button');
const wishStatus = document.getElementById('wish-status');
const wishCount = document.getElementById('wish-count');
let currentWish;

function prepareWish(scores) {
    const code = ['x', 'y', 'z', 'w'].map(axis => (scores[axis] >= 0 ? '+' : '-')).join('');
    currentWish = {code};
    wishForm.reset();
    wishText.disabled = false;
    wishButton.disabled = false;
    wishButton.hidden = false;
    wishStatus.replaceChildren();
    updateWishCount();
}

function updateWishCount() {
    wishCount.textContent = [...wishText.value].length + ' / 200';
}
wishText.addEventListener('input', updateWishCount);

wishForm.addEventListener('submit', async event => {
    event.preventDefault();
    const wish = currentWish;
    const text = wishText.value.trim();
    if (!wish || wishButton.disabled) return;
    if (!text) {
        wishStatus.textContent = '한 가지를 적어 주세요.';
        wishText.focus();
        return;
    }
    wishButton.disabled = true;
    wishText.disabled = true;
    wishStatus.textContent = '보내는 중…';
    try {
        wish.id ??= crypto.randomUUID();
        const body = {id: wish.id, code: wish.code, text};
        wish.tag ??= currentResult?.tag ?? eventTag();
        if (wish.tag) body.tag = wish.tag;
        const device = deviceId(true);
        if (device) body.device_id = device;
        const response = await fetch('/api/wishes', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(12000),
        });
        const data = await response.json();
        if (!response.ok || !data.saved) throw new Error(data.error);
        if (wish !== currentWish) return;
        wishButton.hidden = true;
        const link = document.createElement('a');
        link.href = '/stats' + (wish.tag ? '?tag=' + encodeURIComponent(wish.tag) : '') + '#wishes';
        link.textContent = '공개 집계에서 모두의 바람 보기 →';
        link.style.color = 'var(--green)';
        link.style.fontWeight = '700';
        wishStatus.replaceChildren('보냈어요. 고마워요! ', link);
    } catch (error) {
        if (wish !== currentWish) return;
        wishText.disabled = false;
        wishButton.disabled = false;
        wishStatus.textContent = error instanceof Error && error.message.includes('확인해')
            ? error.message : '보내지 못했어요. 다시 눌러 주세요.';
    }
});

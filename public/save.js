'use strict';

const saveForm = document.getElementById('save-result');
const saveName = document.getElementById('nickname');
const saveButton = document.getElementById('save-button');
const saveStatus = document.getElementById('save-status');
let currentResult;

function prepareSave(scores) {
    currentResult = {scores};
    saveForm.reset();
    saveName.disabled = false;
    saveButton.disabled = false;
    saveStatus.textContent = '';
}

saveForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const result = currentResult;
    if (!result || saveButton.disabled) return;
    saveButton.disabled = true;
    saveName.disabled = true;
    saveStatus.textContent = '저장 중…';
    try {
        result.id ??= crypto.randomUUID();
        const response = await fetch('/api/results', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({id: result.id, scores: result.scores, nickname: saveName.value.trim()}),
            signal: AbortSignal.timeout(12000),
        });
        const data = await response.json();
        if (!response.ok || !data.saved) throw new Error(data.error);
        if (result === currentResult) saveStatus.textContent = '행사 집계에 저장했어요.';
    } catch (error) {
        if (result !== currentResult) return;
        saveName.disabled = false;
        saveButton.disabled = false;
        saveStatus.textContent = error instanceof Error && error.message.includes('확인해')
            ? error.message : '저장을 확인하지 못했어요. 같은 화면에서 다시 눌러 주세요.';
    }
});

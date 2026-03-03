// ============================================================
// popup.js — GitHub AI Code Assistant v2.0
// ============================================================

const OLLAMA_MODEL = 'gpt-oss:120b-cloud';

const urlInput  = document.getElementById('ollamaUrl');
const saveBtn   = document.getElementById('saveBtn');
const testBtn   = document.getElementById('testBtn');
const statusDiv = document.getElementById('status');
const modelDot  = document.getElementById('modelDot');

// ── Load saved settings ────────────────────────────────────
chrome.storage.sync.get(['ollamaUrl'], (result) => {
    if (result.ollamaUrl) urlInput.value = result.ollamaUrl;
    else urlInput.value = 'http://localhost:11434';
});

// ── Save ───────────────────────────────────────────────────
saveBtn.addEventListener('click', () => {
    const url = urlInput.value.trim().replace(/\/+$/, '');
    if (!url || !url.startsWith('http')) {
        showStatus('⚠️ Please enter a valid URL (e.g. http://localhost:11434).', 'error');
        return;
    }
    chrome.storage.sync.set({ ollamaUrl: url }, () => {
        showStatus('✅ Settings saved successfully.', 'success');
        autoHide(3000);
    });
});

// ── Test Connection ────────────────────────────────────────
testBtn.addEventListener('click', () => {
    const url = urlInput.value.trim().replace(/\/+$/, '');
    if (!url) { showStatus('⚠️ Enter a URL first.', 'error'); return; }

    setLoading(true);

    chrome.runtime.sendMessage({ type: 'TEST_CONNECTION', url }, (response) => {
        setLoading(false);

        if (chrome.runtime.lastError) {
            showStatus('❌ Extension error. Try reloading the extension.', 'error');
            return;
        }

        if (response && response.success) {
            if (response.installed) {
                modelDot.style.background = '#3fb950';
                modelDot.style.boxShadow = '0 0 6px #3fb950';
                showStatus(`✅ Connected! Model "${OLLAMA_MODEL}" is ready.`, 'success');
            } else {
                modelDot.style.background = '#d29922';
                modelDot.style.boxShadow = '0 0 6px #d29922';
                showStatus(`⚠️ Ollama is running, but "${OLLAMA_MODEL}" model not found.\nAvailable: ${(response.models || []).slice(0, 3).join(', ') || 'none'}`, 'error');
            }
        } else {
            modelDot.style.background = '#f85149';
            modelDot.style.boxShadow = '0 0 6px #f85149';
            showStatus('❌ Could not connect to Ollama. Is it running?', 'error');
        }

        autoHide(5000);
    });
});

// ── Helpers ────────────────────────────────────────────────
function showStatus(msg, type) {
    statusDiv.textContent = msg;
    statusDiv.className = `status ${type}`;
}

function autoHide(ms) {
    clearTimeout(autoHide._t);
    autoHide._t = setTimeout(() => { statusDiv.style.display = 'none'; }, ms);
}

function setLoading(on) {
    testBtn.textContent = on ? '⏳ Testing…' : 'Test Connection';
    testBtn.disabled    = on;
    saveBtn.disabled    = on;
}

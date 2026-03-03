// ============================================================
// background.js — Service Worker
// GitHub AI Code Assistant v2.0
// Relays LLM requests from content scripts to local Ollama,
// bypassing CORS restrictions.
// ============================================================

const OLLAMA_MODEL       = 'gpt-oss:120b-cloud';
const DEFAULT_OLLAMA_URL = 'http://localhost:11434';

// ── Message Listener ───────────────────────────────────────
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === 'CALL_OLLAMA') {
        handleOllamaCall(request.prompt, sendResponse);
        return true; // Keep message channel open for async response
    }
    if (request.type === 'TEST_CONNECTION') {
        handleTestConnection(request.url, sendResponse);
        return true;
    }
});

// ── Ollama Inference Call ──────────────────────────────────
async function handleOllamaCall(prompt, sendResponse) {
    try {
        const settings = await chrome.storage.sync.get(['ollamaUrl']);
        const baseUrl = settings.ollamaUrl || DEFAULT_OLLAMA_URL;
        const url = `${baseUrl}/api/generate`;

        console.log(`[BG] POST ${url} model=${OLLAMA_MODEL}`);

        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: OLLAMA_MODEL,
                prompt: prompt,
                stream: false,
                options: {
                    temperature: 0.3,
                    num_predict: 2048
                }
            })
        });

        if (!response.ok) {
            if (response.status === 404) {
                sendResponse({ success: false, error: 'MODEL_NOT_FOUND' });
            } else {
                sendResponse({ success: false, error: `API_ERROR_${response.status}` });
            }
            return;
        }

        const data = await response.json();
        sendResponse({ success: true, text: data.response });
    } catch (err) {
        console.error('Fetch error:', err);
        sendResponse({ success: false, error: 'CONNECTION_FAILED' });
    }
}

// ── Connection & Model Check ───────────────────────────────
async function handleTestConnection(baseUrl, sendResponse) {
    try {
        const url = `${baseUrl}/api/tags`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = await response.json();
        const models = (data.models || []).map(m => m.name);
        const installed = models.some(n => n === OLLAMA_MODEL || n.startsWith(OLLAMA_MODEL.split(':')[0]));

        sendResponse({ success: true, installed, models });
    } catch (err) {
        sendResponse({ success: false, error: err.message });
    }
}

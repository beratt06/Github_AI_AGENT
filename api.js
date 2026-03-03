// ============================================================
// api.js — Bridge to Background Service Worker
// GitHub AI Code Assistant v2.0
// ============================================================

/**
 * Sends a prompt to the background service worker which relays it to Ollama.
 */
function callGeminiAPI(prompt) {
    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ type: 'CALL_OLLAMA', prompt }, (response) => {
            // Handle chrome.runtime.lastError (e.g. extension reloaded)
            if (chrome.runtime.lastError) {
                return reject(new Error('Uzantı yenilendi. Lütfen sayfayı yenileyip tekrar deneyin.'));
            }

            if (response && response.success) {
                resolve(response.text);
            } else {
                const errType = response ? response.error : 'UNKNOWN_ERROR';
                if (errType === 'CONNECTION_FAILED') {
                    reject(new Error('Cannot connect to Ollama. Is it running on localhost:11434?'));
                } else if (errType === 'MODEL_NOT_FOUND') {
                    reject(new Error('Model gpt-oss:120b-cloud is not installed in Ollama.'));
                } else {
                    reject(new Error(`API Error: ${errType}`));
                }
            }
        });
    });
}

// ============================================================
// Prompt Templates
// ============================================================

function buildExplainPrompt(code, fileName) {
    return `You are an expert software engineer. Analyze the code from the file "${fileName}".

REQUIREMENT: Explain clearly and concisely what this code does. Respond in TURKISH.

\`\`\`
${code}
\`\`\``;
}

function buildQualityPrompt(code, fileName) {
    return `You are a strict code quality analyst. Evaluate the code in the file "${fileName}".

RESPOND IN TURKISH. Use EXACTLY the format below. Do not add extra text.

**Overall Score:** [0-100]
**Readability:** [Low/Medium/High]
**Maintainability:** [Low/Medium/High]
**Main Issue:** [One short sentence describing the biggest problem]

\`\`\`
${code}
\`\`\``;
}

function buildSecurityPrompt(code, fileName) {
    return `You are a cybersecurity expert. Analyze the code in "${fileName}" for security vulnerabilities.

RESPOND IN TURKISH. Use EXACTLY the format below. Do not add extra text.

**Risk Level:** [Low/Medium/High]
**Main Risk:** [One or two sentences describing the main security concern]

\`\`\`
${code}
\`\`\``;
}

function buildRefactorPrompt(code, fileName) {
    return `You are a senior software engineer. Provide actionable refactoring suggestions for the code in "${fileName}".

REQUIREMENTS:
- Provide exactly 2-3 bullet points.
- Suggestions must be concrete and written in TURKISH.
- Include a short code snippet where relevant.

\`\`\`
${code}
\`\`\``;
}

function buildRepoAnalysisPrompt(repoName, context) {
    return `You are a senior software architecture analyst. Based on the information below about the GitHub repository "${repoName}", write a concise TURKISH summary.

REQUIREMENTS:
- Maximum 150-200 words total.
- Use EXACTLY the format below. Do not add extra sections.
- If some data is missing, make a reasonable inference from what is available.

**Project Type:** [e.g. Web App, CLI Tool, Library, API, Mobile App, Game, etc.]
**Overall Quality:** [0-100]
**Strength:** [The main strength in one sentence]
**Weakness:** [The main weakness in one sentence]
**Security Risk:** [Low/Medium/High]

Repository Context:
${context}`;
}

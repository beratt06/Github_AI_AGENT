// ============================================================
// content.js — GitHub AI Code Assistant v2.0
// File Mode: side panel with 4 analysis actions
// Repo Mode: single "Analyze Repository" button
// ============================================================

(function () {
    'use strict';

    // ── Constants ──────────────────────────────────────────
    const EXT_ID = 'gh-ai';
    const PANEL_ID = `${EXT_ID}-side-panel`;
    const FAB_ID = `${EXT_ID}-fab`;
    const REPO_BTN_ID = `${EXT_ID}-repo-btn`;
    const REPO_DASH_ID = `${EXT_ID}-repo-dashboard`;
    const CODE_CHAR_LIMIT = 12000;

    // ── Logging ────────────────────────────────────────────
    const log = (...a) => console.log('[GH-AI]', ...a);

    // ── Markdown → HTML ────────────────────────────────────
    function md(text) {
        if (!text) return '';
        return text
            .replace(/```([\s\S]*?)```/g, '<div class="gh-ai-code-preview"><pre>$1</pre></div>')
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.*?)\*/g, '<em>$1</em>')
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/\n\n/g, '<br><br>')
            .replace(/\n[-•] (.*)/g, '<li>$1</li>')
            .replace(/(<li>.*<\/li>)/gs, '<ul>$1</ul>');
    }

    // ── Parse structured LLM responses ────────────────────
    function parseStructuredResult(text) {
        const r = {};
        // Each key may have multi-word content after the colon
        const match = (key) => {
            const regex = new RegExp(`\\*\\*${key}:\\*\\*\\s*(.+)`, 'i');
            const m = text.match(regex);
            return m ? m[1].trim().replace(/\*+/g, '') : null;
        };
        r.score          = parseInt(match('Overall Score') || match('Overall Quality') || '0') || 0;
        r.overallQuality = match('Overall Quality') || match('Overall Score');
        r.readability    = match('Readability');
        r.maintainability = match('Maintainability');
        r.mainIssue      = match('Main Issue');
        r.riskLevel      = match('Risk Level');
        r.mainRisk       = match('Main Risk');
        r.projectType    = match('Project Type');
        r.strength       = match('Strength');
        r.weakness       = match('Weakness');
        r.securityRisk   = match('Security Risk');
        return r;
    }

    // ── Badge CSS class ────────────────────────────────────
    function badgeCls(level) {
        if (!level) return 'low';
        const l = level.toLowerCase();
        if (l.includes('high')  || l.includes('yüksek')) return 'high';
        if (l.includes('medium')|| l.includes('orta'))   return 'medium';
        return 'low';
    }

    // ── Score gauge SVG ────────────────────────────────────
    function scoreGauge(score) {
        const n = Math.min(100, Math.max(0, score));
        const offset = 283 - (283 * n / 100);
        const color = n >= 70 ? '#3fb950' : n >= 40 ? '#d29922' : '#f85149';
        return `
        <div class="gh-ai-gauge-container">
            <div class="gh-ai-gauge">
                <svg viewBox="0 0 100 100">
                    <circle class="gh-ai-gauge-bg" cx="50" cy="50" r="45"></circle>
                    <circle class="gh-ai-gauge-top" cx="50" cy="50" r="45"
                        style="stroke:${color}; stroke-dashoffset:${offset};"></circle>
                </svg>
                <div class="gh-ai-gauge-val" style="color:${color}">${n}</div>
            </div>
            <div class="gh-ai-gauge-label">QUALITY SCORE</div>
        </div>`;
    }

    // ── Code extractor (multi-strategy + raw URL fallback) ───────────────
    async function extractCode() {
        // 1. CodeMirror (new GitHub editor, 2023+)
        const cmLines = document.querySelectorAll('.cm-content .cm-line');
        if (cmLines.length > 0) {
            const t = Array.from(cmLines).map(l => l.textContent).join('\n').trim();
            if (t.length > 10) return t.slice(0, CODE_CHAR_LIMIT);
        }

        // 2. React file lines
        const reactLines = document.querySelectorAll(
            '.react-file-line, [data-testid="code-cell"] .pl-c, .react-code-lines .react-file-line'
        );
        if (reactLines.length > 0) {
            const t = Array.from(reactLines).map(l => l.textContent).join('\n').trim();
            if (t.length > 10) return t.slice(0, CODE_CHAR_LIMIT);
        }

        // 3. Blob code inner cells (classic GitHub)
        const blobInner = document.querySelectorAll('.blob-code-inner');
        if (blobInner.length > 0) {
            const t = Array.from(blobInner).map(c => c.textContent).join('\n').trim();
            if (t.length > 10) return t.slice(0, CODE_CHAR_LIMIT);
        }

        // 4. Hidden textarea (some GitHub views populate this)
        const ta = document.querySelector('#read-only-cursor-text-area');
        if (ta && ta.value && ta.value.trim().length > 10) {
            return ta.value.slice(0, CODE_CHAR_LIMIT);
        }

        // 5. Generic blob wrapper
        const blobWrapper = document.querySelector(
            '.blob-wrapper, [data-testid="blob-content-container"], .js-file-line-container'
        );
        if (blobWrapper && blobWrapper.innerText.trim().length > 10) {
            return blobWrapper.innerText.slice(0, CODE_CHAR_LIMIT);
        }

        // 6. <table class="highlight"> (old GitHub)
        const tbl = document.querySelector('table.highlight');
        if (tbl && tbl.innerText.trim().length > 10) {
            return tbl.innerText.slice(0, CODE_CHAR_LIMIT);
        }

        // 7. Any code element with substantial content
        const codeEl = document.querySelector('code[class], pre > code');
        if (codeEl && codeEl.innerText.trim().length > 10) {
            return codeEl.innerText.slice(0, CODE_CHAR_LIMIT);
        }

        // 8. Raw URL fallback — fetch the actual raw file from GitHub
        try {
            const rawUrl = window.location.href.replace('/blob/', '/raw/');
            log('Falling back to raw fetch:', rawUrl);
            const resp = await fetch(rawUrl);
            if (resp.ok) {
                const text = await resp.text();
                if (text.trim().length > 10) return text.slice(0, CODE_CHAR_LIMIT);
            }
        } catch (e) {
            log('Raw fetch failed:', e.message);
        }

        return null;
    }

    // ── Page detection ─────────────────────────────────────
    function isFilePage() { return /\/blob\//.test(window.location.pathname); }
    function isRepoMainPage() {
        const path = window.location.pathname;
        const parts = path.split('/').filter(Boolean);
        // owner/repo  OR  owner/repo/tree/branch  OR  owner/repo/tree/branch/subdir
        if (parts.length < 2) return false;
        if (/\/(blob|commit|pull|issues|actions|releases|wiki|settings|graphs|security|pulse|network)/.test(path)) return false;
        return parts.length === 2 || /\/tree\//.test(path);
    }

    // ── Repo helpers ───────────────────────────────────────
    function getRepoInfo() {
        const parts = window.location.pathname.split('/').filter(Boolean);
        return { user: parts[0], name: parts[1], fullName: `${parts[0]}/${parts[1]}` };
    }

    function scrapeRepoData() {
        // ─ Description ─
        const descSelectors = [
            'p[data-testid="repo-description"]',
            '.f4.my-3',
            '.repository-description p',
        ];
        let description = '';
        for (const s of descSelectors) {
            const el = document.querySelector(s);
            if (el && el.textContent.trim()) { description = el.textContent.trim(); break; }
        }

        // ─ Languages ─
        const langEls = document.querySelectorAll(
            'a[data-ga-click*="language"] span:last-child, ' +
            '.Progress-item + span, ' +
            '[data-testid="language-stats"] li'
        );
        const languages = Array.from(langEls)
            .map(el => el.textContent.trim()).filter(Boolean).slice(0, 8);

        // Fallback: language bar items
        if (languages.length === 0) {
            document.querySelectorAll('li.d-inline span.color-fg-default').forEach(el => {
                const t = el.textContent.trim();
                if (t && !t.includes('%')) languages.push(t);
            });
        }

        // ─ File list (up to 15 entries) ─
        const fileSelectors = [
            'table.files tr td.content a[href*="/blob/"]',
            'table.files tr td.content a',
            'tr.react-directory-row a[href*="/blob/"]',
            'tr.react-directory-row a[href*="/tree/"]',
            '[data-testid="file-list"] a',
            '.PRIVATE_TreeView-item-content span',
            'a.js-navigation-open[href*="/blob/"]',
            'a.js-navigation-open[href*="/tree/"]',
        ];
        let files = [];
        for (const s of fileSelectors) {
            const found = Array.from(document.querySelectorAll(s))
                .map(el => el.textContent.trim()).filter(Boolean);
            if (found.length > 0) { files = found.slice(0, 15); break; }
        }

        // ─ README snippet ─
        const readmeEl = document.querySelector(
            '#readme .markdown-body, article.markdown-body, [data-testid="readme"] .markdown-body'
        );
        const readmeSnippet = readmeEl
            ? readmeEl.innerText.replace(/\s+/g, ' ').trim().slice(0, 600)
            : '';

        // ─ Stars / Forks ─
        const starsEl = document.querySelector(
            '#repo-stars-counter-star, [data-testid="repo-stars"], a[href$="/stargazers"] strong'
        );
        const forksEl = document.querySelector(
            '#repo-network-counter, [data-testid="repo-forks"], a[href$="/forks"] strong'
        );
        const stars = starsEl?.innerText?.trim() || '?';
        const forks = forksEl?.innerText?.trim() || '?';

        return { description, languages, files, readmeSnippet, stars, forks };
    }

    // ══════════════════════════════════════════════════════
    //  FILE MODE — Side Panel
    // ══════════════════════════════════════════════════════

    function createSidePanel() {
        if (document.getElementById(PANEL_ID)) return;

        const panel = document.createElement('div');
        panel.id = PANEL_ID;
        panel.innerHTML = `
        <div class="gh-ai-panel-header">
            <div class="gh-ai-panel-header-left">
                <div class="gh-ai-panel-logo">🤖</div>
                <div>
                    <div class="gh-ai-panel-title">AI Code Assistant</div>
                    <div class="gh-ai-panel-subtitle">Powered by local LLM</div>
                </div>
            </div>
            <button class="gh-ai-panel-close" id="${EXT_ID}-close-btn" title="Close panel">✕</button>
        </div>
        <div class="gh-ai-panel-body">
            <div class="gh-ai-btn-group">
                <button class="gh-ai-action-btn" data-action="explain" title="Explain what this code does">
                    <span class="btn-icon">🔍</span>
                    <span class="btn-label">Explain Code</span>
                </button>
                <button class="gh-ai-action-btn" data-action="quality" title="Score code quality">
                    <span class="btn-icon">📊</span>
                    <span class="btn-label">Code Quality</span>
                </button>
                <button class="gh-ai-action-btn" data-action="security" title="Check for security risks">
                    <span class="btn-icon">🛡️</span>
                    <span class="btn-label">Security Check</span>
                </button>
                <button class="gh-ai-action-btn" data-action="refactor" title="Get refactoring suggestions">
                    <span class="btn-icon">✨</span>
                    <span class="btn-label">Refactor</span>
                </button>
            </div>
            <div id="${EXT_ID}-results" class="gh-ai-results-container">
                <div class="gh-ai-placeholder">
                    <div class="gh-ai-placeholder-icon">💡</div>
                    <p>Select an action above to start AI analysis.</p>
                </div>
            </div>
        </div>`;

        document.body.appendChild(panel);

        panel.querySelector(`#${EXT_ID}-close-btn`).addEventListener('click', () => {
            panel.classList.add('gh-ai-panel-hidden');
            const fab = document.getElementById(FAB_ID);
            if (fab) fab.style.display = 'flex';
        });

        panel.querySelectorAll('.gh-ai-action-btn').forEach(btn =>
            btn.addEventListener('click', () => handleFileAction(btn))
        );

        log('Side panel created');
    }

    function createFAB() {
        if (document.getElementById(FAB_ID)) return;

        const fab = document.createElement('button');
        fab.id = FAB_ID;
        fab.title = 'Open AI Code Assistant';
        fab.innerHTML = '🤖';
        fab.style.display = 'none';
        document.body.appendChild(fab);

        fab.addEventListener('click', () => {
            const panel = document.getElementById(PANEL_ID);
            if (panel) {
                panel.classList.remove('gh-ai-panel-hidden');
                fab.style.display = 'none';
            }
        });
    }

    async function handleFileAction(btn) {
        const action = btn.dataset.action;
        const results = document.getElementById(`${EXT_ID}-results`);

        document.querySelectorAll('.gh-ai-action-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        results.innerHTML = `
        <div class="gh-ai-loading">
            <div class="gh-ai-spinner"></div>
            <span>Analyzing with AI…</span>
        </div>`;

        try {
            const fileName = window.location.pathname.split('/').pop();
            const code = await extractCode();
            if (!code || code.trim().length < 10) {
                throw new Error('Could not extract code. Try waiting for the page to fully load, or open the file in GitHub\'s classic view.');
            }

            const prompts = {
                explain:  buildExplainPrompt(code, fileName),
                quality:  buildQualityPrompt(code, fileName),
                security: buildSecurityPrompt(code, fileName),
                refactor: buildRefactorPrompt(code, fileName),
            };

            const response = await callGeminiAPI(prompts[action]);

            if (action === 'quality') {
                renderQuality(results, response);
            } else if (action === 'security') {
                renderSecurity(results, response);
            } else {
                renderMarkdown(results, action, response);
            }

        } catch (err) {
            log('Action error:', err);
            results.innerHTML = `
            <div class="gh-ai-card gh-ai-card-error">
                <div class="gh-ai-card-header">⚠️ Error</div>
                <div class="gh-ai-card-body">${err.message}</div>
            </div>`;
        }
    }

    function renderQuality(container, response) {
        const d = parseStructuredResult(response);
        container.innerHTML = `
        <div class="gh-ai-result-section">
            ${scoreGauge(d.score)}
            <div class="gh-ai-card">
                <div class="gh-ai-card-header">📊 Quality Metrics</div>
                <div class="gh-ai-card-body">
                    <div class="gh-ai-metric-row">
                        <span>Readability</span>
                        <span class="gh-ai-badge ${badgeCls(d.readability)}">${d.readability || '—'}</span>
                    </div>
                    <div class="gh-ai-metric-row">
                        <span>Maintainability</span>
                        <span class="gh-ai-badge ${badgeCls(d.maintainability)}">${d.maintainability || '—'}</span>
                    </div>
                    ${d.mainIssue ? `
                    <div class="gh-ai-metric-issue">
                        <strong>Main Issue</strong>
                        <p>${d.mainIssue}</p>
                    </div>` : ''}
                </div>
            </div>
        </div>`;
    }

    function renderSecurity(container, response) {
        const d = parseStructuredResult(response);
        const cls = badgeCls(d.riskLevel);
        container.innerHTML = `
        <div class="gh-ai-result-section">
            <div class="gh-ai-card gh-ai-card-security risk-${cls}">
                <div class="gh-ai-card-header">🛡️ Security Analysis</div>
                <div class="gh-ai-card-body">
                    <div class="gh-ai-metric-row">
                        <span>Risk Level</span>
                        <span class="gh-ai-badge ${cls}">${d.riskLevel || '—'}</span>
                    </div>
                    ${d.mainRisk ? `
                    <div class="gh-ai-metric-issue">
                        <strong>Main Risk</strong>
                        <p>${d.mainRisk}</p>
                    </div>` : ''}
                </div>
            </div>
        </div>`;
    }

    function renderMarkdown(container, action, response) {
        const titles = { explain: '🔍 Code Explanation', refactor: '✨ Refactor Suggestions' };
        container.innerHTML = `
        <div class="gh-ai-result-section">
            <div class="gh-ai-card">
                <div class="gh-ai-card-header">${titles[action] || action}</div>
                <div class="gh-ai-card-body">${md(response)}</div>
            </div>
        </div>`;
    }

    // ══════════════════════════════════════════════════════
    //  REPO MODE — Analyze Repository Button
    // ══════════════════════════════════════════════════════

    function createRepoButton() {
        if (document.getElementById(REPO_BTN_ID)) return;

        // Modern GitHub: the action bar above the file table
        const target =
            // New React-based GitHub layout
            document.querySelector('[data-testid="nav-action-pane"]') ||
            document.querySelector('div[class*="Box-header"] > div') ||
            document.querySelector('.file-navigation') ||
            document.querySelector('[aria-label="Repository files"]')?.closest('form') ||
            // Fallback: prepend inside repository content
            document.querySelector('#repository-container-header') ||
            document.querySelector('.repository-content');

        if (!target) { log('Repo button: no target found'); return; }

        const wrapper = document.createElement('div');
        wrapper.className = 'gh-ai-repo-btn-wrapper';

        const btn = document.createElement('button');
        btn.id = REPO_BTN_ID;
        btn.innerHTML = `<span class="btn-icon">🤖</span><span>Analyze Repository</span>`;
        wrapper.appendChild(btn);

        // Try to insert right after the target, or prepend inside it
        const inside = ['repository-content', 'repositories'].some(c => target.classList.contains(c));
        if (inside) {
            target.prepend(wrapper);
        } else {
            target.insertAdjacentElement('afterend', wrapper);
        }

        btn.addEventListener('click', handleRepoAction);
        log('Repo button created, target:', target.className || target.tagName);
    }

    async function handleRepoAction() {
        const btn = document.getElementById(REPO_BTN_ID);

        let dashboard = document.getElementById(REPO_DASH_ID);
        if (!dashboard) {
            dashboard = document.createElement('div');
            dashboard.id = REPO_DASH_ID;
            const content = document.querySelector('.repository-content') || document.body;
            content.prepend(dashboard);
        }

        if (btn) { btn.disabled = true; btn.innerHTML = `<span class="gh-ai-spinner"></span><span>Analyzing…</span>`; }

        dashboard.innerHTML = `
        <div class="gh-ai-loading" style="padding:24px;">
            <div class="gh-ai-spinner"></div>
            <span>Collecting file metrics and generating summary…</span>
        </div>`;

        try {
            const { fullName } = getRepoInfo();
            const repo = scrapeRepoData();

            // Build a rich context string for the LLM
            const contextLines = [];
            if (repo.description) contextLines.push(`Description: ${repo.description}`);
            if (repo.stars !== '?') contextLines.push(`Stars: ${repo.stars}  Forks: ${repo.forks}`);
            if (repo.languages.length) contextLines.push(`Languages: ${repo.languages.join(', ')}`);
            if (repo.files.length) {
                contextLines.push(`Files (up to 15):`);
                repo.files.forEach(f => contextLines.push(`  - ${f}`));
            } else {
                contextLines.push('Files: (could not detect file list — infer from repo name and languages)');
            }
            if (repo.readmeSnippet) contextLines.push(`README excerpt: ${repo.readmeSnippet}`);

            const metrics = contextLines.join('\n');

            const response = await callGeminiAPI(buildRepoAnalysisPrompt(fullName, metrics));
            const d = parseStructuredResult(response);

            const qualityScore = parseInt(d.overallQuality) || d.score || 0;
            const qualityColor = qualityScore >= 70 ? '#3fb950' : qualityScore >= 40 ? '#d29922' : '#f85149';

            dashboard.innerHTML = `
            <div class="gh-repo-dashboard-header">
                <div class="gh-repo-icon">🤖</div>
                <div style="flex:1; min-width:0;">
                    <div class="gh-ai-panel-title">Repository Analysis</div>
                    <div class="gh-ai-panel-subtitle" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${fullName}</div>
                </div>
                <button class="gh-repo-close-btn" id="${EXT_ID}-repo-close" title="Close">✕</button>
            </div>

            <div class="gh-repo-meta">
                <div class="gh-meta-item">
                    <div class="gh-meta-label">Project Type</div>
                    <div class="gh-meta-val">${d.projectType || 'General'}</div>
                </div>
                <div class="gh-meta-item">
                    <div class="gh-meta-label">Overall Quality</div>
                    <div class="gh-meta-val" style="color:${qualityColor};font-size:20px;">${qualityScore > 0 ? qualityScore + '<span style="font-size:12px;color:var(--text-muted)"> / 100</span>' : '—'}</div>
                </div>
                <div class="gh-meta-item">
                    <div class="gh-meta-label">Security Risk</div>
                    <div class="gh-meta-val" style="margin-top:6px;">
                        <span class="gh-ai-badge ${badgeCls(d.securityRisk)}">${d.securityRisk || 'Low'}</span>
                    </div>
                </div>
                <div class="gh-meta-item">
                    <div class="gh-meta-label">Languages</div>
                    <div class="gh-meta-val" style="font-size:11px;white-space:normal;line-height:1.4;">${repo.languages.slice(0,4).join(', ') || '—'}</div>
                </div>
            </div>

            <div class="gh-ai-card">
                <div class="gh-ai-card-header">💡 Key Findings</div>
                <div class="gh-ai-card-body">
                    <div class="gh-ai-finding">
                        <span class="gh-finding-label gh-finding-strength">✅ Strength</span>
                        <p>${d.strength || 'Well-structured codebase.'}</p>
                    </div>
                    <div class="gh-ai-finding">
                        <span class="gh-finding-label gh-finding-weakness">⚠️ Weakness</span>
                        <p>${d.weakness || 'No critical weakness detected.'}</p>
                    </div>
                </div>
            </div>

            ${repo.description ? `
            <div class="gh-ai-card">
                <div class="gh-ai-card-header">📖 Repository Description</div>
                <div class="gh-ai-card-body">${repo.description}</div>
            </div>` : ''}`;

            document.getElementById(`${EXT_ID}-repo-close`)?.addEventListener('click', () => {
                dashboard.remove();
                if (btn) { btn.disabled = false; btn.innerHTML = `<span class="btn-icon">🤖</span><span>Analyze Repository</span>`; }
            });

        } catch (err) {
            log('Repo error:', err);
            dashboard.innerHTML = `
            <div class="gh-ai-card gh-ai-card-error">
                <div class="gh-ai-card-header">⚠️ Error</div>
                <div class="gh-ai-card-body">${err.message}</div>
            </div>`;
        } finally {
            if (btn && btn.disabled) {
                btn.disabled = false;
                btn.innerHTML = `<span class="btn-icon">🤖</span><span>Analyze Repository</span>`;
            }
        }
    }

    // ══════════════════════════════════════════════════════
    //  Lifecycle & Navigation Observer
    // ══════════════════════════════════════════════════════

    let lastUrl = '';
    let initTimer = null;

    function init() {
        const url = window.location.href;
        if (url === lastUrl) return;
        lastUrl = url;
        log('URL changed to:', url);

        if (isFilePage()) {
            createSidePanel();
            createFAB();
            const panel = document.getElementById(PANEL_ID);
            if (panel) panel.classList.remove('gh-ai-panel-hidden');
            const fab = document.getElementById(FAB_ID);
            if (fab) fab.style.display = 'none';
        }

        if (isRepoMainPage()) {
            // GitHub renders components asynchronously — retry a few times
            let attempts = 0;
            function tryCreateRepoButton() {
                createRepoButton();
                if (!document.getElementById(REPO_BTN_ID) && attempts++ < 8) {
                    setTimeout(tryCreateRepoButton, 600);
                }
            }
            tryCreateRepoButton();
        }
    }

    // Debounced observer to avoid init() spam during DOM updates
    const observer = new MutationObserver(() => {
        clearTimeout(initTimer);
        initTimer = setTimeout(init, 300);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });

    init();
    log('GitHub AI Code Assistant v2.0 initialized');
})();


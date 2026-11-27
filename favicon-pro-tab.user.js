// ==UserScript==
// @name         Favicon per Emoji oder Logo pro Tab
// @namespace    https://example.local/
// @version      1.9.1
// @description  Debug-Version, in der neue Tabs standardmäßig mit 1️⃣🆕 starten, plus optionale Vererbung und Debug-Fenster.
// @match        *://*/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    const STORAGE_KEY = 'tabFaviconAssignmentsDebug11';
    const TAB_ID_KEY = 'tabFaviconCurrentTabIdDebug11';
    const RECENT_KEY = 'tabFaviconRecentEmojiListDebug11';
    const BUTTON_ID = 'tab-favicon-button-debug';
    const PANEL_ID = 'tab-favicon-panel-debug';
    const BAR_ID = 'tab-favicon-color-bar-debug';
    const STATUS_ID = 'tab-favicon-status-debug';
    const RECENT_LIMIT = 24;
    const INHERIT_KEY = 'tabFaviconInheritToOpenedTabs';
    const COUNTER_KEY = 'tabFaviconSequentialCounter';
    const DEFAULT_RECENTS = ['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣','🔟','✅','⭐','📌','⚠️','🔒','📄','💼','🧠','🛠️','📬','🔖','🚩','📎','📁'];

    let store = GM_getValue(STORAGE_KEY, {});
    let recentList = GM_getValue(RECENT_KEY, DEFAULT_RECENTS);
    let tabId = sessionStorage.getItem(TAB_ID_KEY);
    if (!tabId) {
        tabId = 'tab-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
        sessionStorage.setItem(TAB_ID_KEY, tabId);
    }

    const EMPTY_STATE = { mode: '', emoji: '', color: '', imageData: '', imageName: '' };
    let currentState = store[tabId] || null;
    let headObserver = null;
    let refreshTimer = null;
    let heartbeat = null;
    let debugLines = [];
    let statusHideTimer = null;
    let dragState = null;

    let inheritToOpenedTabs = GM_getValue(INHERIT_KEY, false);

    function numberToEmoji(number) {
        const map = { 0: '0️⃣', 1: '1️⃣', 2: '2️⃣', 3: '3️⃣', 4: '4️⃣', 5: '5️⃣', 6: '6️⃣', 7: '7️⃣', 8: '8️⃣', 9: '9️⃣', 10: '🔟' };
        if (map[number]) return map[number];
        return String(number).split('').map(d => map[Number(d)] || d).join('');
    }

    function createSequentialState() {
        const next = Number(GM_getValue(COUNTER_KEY, 0)) + 1;
        GM_setValue(COUNTER_KEY, next);
        return { mode: 'emoji', emoji: numberToEmoji(next), color: '#5b8def', imageData: '', imageName: '' };
    }

    function cloneState(state) {
        return state ? JSON.parse(JSON.stringify(state)) : createSequentialState();
    }

    function getStateSummary(state) {
        if (!state || !state.mode) return 'leer';
        if (state.mode === 'emoji') return `Emoji ${state.emoji || ''}`.trim();
        if (state.mode === 'image') return `Logo ${state.imageName || ''}`.trim();
        return state.mode;
    }

    function showStatusBox() {
        const box = ensureStatusBox();
        clearTimeout(statusHideTimer);
        clearTimeout(box._hideDisplayTimer || 0);
        box.style.display = 'block';
        void box.offsetHeight;
        box.style.opacity = '1';
        statusHideTimer = setTimeout(() => {
            box.style.opacity = '0';
            clearTimeout(box._hideDisplayTimer || 0);
            box._hideDisplayTimer = setTimeout(() => {
                box.style.display = 'none';
                box.style.opacity = '0';
            }, 300);
        }, 3000);
    }

    function logStatus(message) {
        const time = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        debugLines.unshift(`${time} - ${message}`);
        debugLines = debugLines.slice(0, 4);
        const box = ensureStatusBox();
        box.innerHTML = debugLines.map(line => `<div>${line}</div>`).join('');
        showStatusBox();
    }

    function ensureHead() {
        return document.head || document.getElementsByTagName('head')[0] || document.documentElement;
    }

    function svgDataUrlFromEmoji(emoji) {
        const safeEmoji = String(emoji || '').trim();
        const svg = `
            <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
                <rect width="64" height="64" rx="12" fill="white"/>
                <text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle" font-size="44">${safeEmoji}</text>
            </svg>
        `;
        return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
    }

    function guessColorFromEmoji(emoji) {
        if (/✅|🍀|🌿|🌱/.test(emoji)) return '#27ae60';
        if (/⭐|🌟|💛|☀️|💡/.test(emoji)) return '#f1c40f';
        if (/🚩|❤️|❌|❗/.test(emoji)) return '#e74c3c';
        if (/🔵|💙|🌊|🌐/.test(emoji)) return '#3498db';
        if (/🔥|⚡|🍊|⏰/.test(emoji)) return '#f39c12';
        if (/💜|🔮/.test(emoji)) return '#9b59b6';
        return '#5b8def';
    }

    function normalizeRecentList(list) {
        const unique = [];
        for (const item of list || []) {
            const clean = String(item || '').trim();
            if (clean && !unique.includes(clean)) unique.push(clean);
            if (unique.length >= RECENT_LIMIT) break;
        }
        while (unique.length < RECENT_LIMIT) {
            const fallback = DEFAULT_RECENTS[unique.length] || '✅';
            if (!unique.includes(fallback)) unique.push(fallback); else break;
        }
        return unique.slice(0, RECENT_LIMIT);
    }

    function rememberRecentEmoji(emoji) {
        const clean = String(emoji || '').trim();
        if (!clean) return;
        recentList = normalizeRecentList([clean, ...recentList.filter(item => item !== clean)]).slice(0, RECENT_LIMIT);
        GM_setValue(RECENT_KEY, recentList);
    }

    function saveState(state) {
        store[tabId] = state;
        GM_setValue(STORAGE_KEY, store);
        currentState = state;
        logStatus(`Status gespeichert: ${state.mode || 'leer'}`);
    }

    function clearState() {
        delete store[tabId];
        GM_setValue(STORAGE_KEY, store);
        currentState = Object.assign({}, EMPTY_STATE);
        logStatus('Status zurückgesetzt');
    }

    function removeOwnFavicon() {
        document.querySelectorAll('link[data-custom-favicon="1"]').forEach((link) => link.remove());
        logStatus('Eigene Favicon-Links entfernt');
    }

    function ensureColorBar() {
        let bar = document.getElementById(BAR_ID);
        if (!bar) {
            bar = document.createElement('div');
            bar.id = BAR_ID;
            bar.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:3px;z-index:2147483646;pointer-events:none;display:none;box-shadow:0 0 8px rgba(0,0,0,0.18);';
            document.body.appendChild(bar);
        }
        return bar;
    }

    function updateColorBar() {
        const bar = ensureColorBar();
        if (currentState.color) {
            bar.style.display = 'block';
            bar.style.background = currentState.color;
        } else {
            bar.style.display = 'none';
        }
    }

    function getCurrentFaviconHref() {
        if (currentState.mode === 'emoji' && currentState.emoji) return svgDataUrlFromEmoji(currentState.emoji);
        if (currentState.mode === 'image' && currentState.imageData) return currentState.imageData;
        return '';
    }

    function writePendingInheritance() {
        if (!inheritToOpenedTabs || !currentState.mode) return;
        try {
            window.name = JSON.stringify({
                __tabFaviconInheritedState: cloneState(currentState),
                ts: Date.now(),
                from: location.origin
            });
            logStatus(`Vererbung vorbereitet: ${getStateSummary(currentState)}`);
        } catch (error) {
            logStatus('Vererbung konnte nicht vorbereitet werden');
        }
    }

    function clearPendingInheritanceSoon() {
        setTimeout(() => {
            try {
                const data = JSON.parse(window.name || '{}');
                if (data && data.__tabFaviconInheritedState) {
                    window.name = '';
                }
            } catch (error) {}
        }, 1500);
    }

    function tryApplyInheritedState() {
        try {
            const data = JSON.parse(window.name || '{}');
            if (!data || !data.__tabFaviconInheritedState) return false;
            if (Date.now() - (data.ts || 0) > 8000) {
                window.name = '';
                return false;
            }
            if (currentState && currentState.mode) {
                window.name = '';
                return false;
            }
            const inherited = cloneState(data.__tabFaviconInheritedState);
            saveState(inherited);
            window.name = '';
            logStatus(`Vererbtes Icon übernommen: ${getStateSummary(inherited)}`);
            return true;
        } catch (error) {
            return false;
        }
    }

    function ensureManagedLink(relValue, href, typeValue) {
        const head = ensureHead();
        let link = document.querySelector(`link[data-custom-favicon="1"][rel="${relValue}"]`);
        if (!link) {
            link = document.createElement('link');
            link.setAttribute('data-custom-favicon', '1');
            link.setAttribute('rel', relValue);
            head.appendChild(link);
            logStatus(`Link erzeugt: ${relValue}`);
        }
        if (typeValue) link.setAttribute('type', typeValue);
        link.setAttribute('href', href);
        if (head.lastElementChild !== link) head.appendChild(link);
    }

    function enforceFavicon() {
        const href = getCurrentFaviconHref();
        if (!href) {
            logStatus('Kein aktives Favicon zum Erzwingen');
            return;
        }

        const typeValue = currentState.mode === 'emoji' ? 'image/svg+xml' : 'image/png';
        ensureManagedLink('icon', href, typeValue);
        ensureManagedLink('shortcut icon', href, typeValue);
        ensureManagedLink('alternate icon', href, typeValue);

        const head = ensureHead();
        const competingIcons = head.querySelectorAll('link[rel*="icon"]:not([data-custom-favicon="1"])');
        let count = 0;
        competingIcons.forEach((icon) => {
            count += 1;
            icon.disabled = true;
            icon.setAttribute('href', href);
        });

        updateButton();
        updateColorBar();
        logStatus(`Favicon gesetzt, fremde Links angepasst: ${count}`);
    }

    function applyEmoji(emoji) {
        const cleanEmoji = String(emoji || '').trim();
        if (!cleanEmoji) return;
        const color = guessColorFromEmoji(cleanEmoji);
        saveState({ mode: 'emoji', emoji: cleanEmoji, color, imageData: '', imageName: '' });
        rememberRecentEmoji(cleanEmoji);
        enforceFavicon();
        logStatus(`Emoji übernommen: ${cleanEmoji}`);
    }

    function applyImage(dataUrl, fileName) {
        if (!dataUrl) return;
        saveState({ mode: 'image', emoji: '', color: '#5b8def', imageData: dataUrl, imageName: fileName || 'Logo' });
        enforceFavicon();
        setTimeout(enforceFavicon, 150);
        setTimeout(enforceFavicon, 600);
        logStatus(`Logo übernommen: ${fileName || 'Bild'}`);
    }

    function restoreState() {
        if (!currentState) currentState = Object.assign({}, EMPTY_STATE);
        enforceFavicon();
        logStatus('Gespeicherte Zuweisung wiederhergestellt');
    }

    function scheduleEnforce() {
        if (!getCurrentFaviconHref()) return;
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(() => {
            logStatus('Änderung erkannt, setze Favicon erneut');
            enforceFavicon();
        }, 50);
    }

    function watchHead() {
        const head = ensureHead();
        if (!head || headObserver) return;
        headObserver = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                if (mutation.type === 'childList') {
                    const touchedIcon = [...mutation.addedNodes, ...mutation.removedNodes].some((node) => node.nodeType === 1 && node.matches && node.matches('link[rel*="icon"]'));
                    if (touchedIcon) {
                        logStatus('MutationObserver: Icon-Link verändert');
                        scheduleEnforce();
                        return;
                    }
                }
                if (mutation.type === 'attributes') {
                    const target = mutation.target;
                    if (target.matches && target.matches('link[rel*="icon"]')) {
                        logStatus('MutationObserver: Icon-Attribute geändert');
                        scheduleEnforce();
                        return;
                    }
                }
            }
        });
        headObserver.observe(head, { childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'rel'] });
        logStatus('Überwachung für Favicon-Änderungen aktiv');
    }

    function closePanel() {
        const panel = document.getElementById(PANEL_ID);
        if (panel) panel.remove();
        document.removeEventListener('mousedown', handleOutside, true);
        document.removeEventListener('keydown', handleEsc, true);
    }

    function handleOutside(event) {
        const panel = document.getElementById(PANEL_ID);
        const button = document.getElementById(BUTTON_ID);
        if (!panel) return;
        if (panel.contains(event.target)) return;
        if (button && button.contains(event.target)) return;
        closePanel();
    }

    function handleEsc(event) {
        if (event.key === 'Escape') closePanel();
    }

    function updateButton() {
        const button = document.getElementById(BUTTON_ID);
        if (!button) return;
        if (currentState.mode === 'emoji' && currentState.emoji) button.textContent = currentState.emoji;
        else if (currentState.mode === 'image' && currentState.imageData) button.textContent = '🖼️';
        else button.textContent = '🙂';
        button.title = currentState.mode === 'image' ? `Logo-Favicon: ${currentState.imageName || 'Bild'}` : currentState.emoji ? `Favicon-Emoji: ${currentState.emoji}` : 'Favicon wählen';
        button.style.background = currentState.color || 'rgba(32,32,32,0.82)';
    }

    function buildRecentGrid(container, input, topLine) {
        const normalized = normalizeRecentList(recentList);
        recentList = normalized;
        GM_setValue(RECENT_KEY, recentList);
        const grid = document.createElement('div');
        grid.style.cssText = 'display:grid;grid-template-columns:repeat(6,1fr);gap:6px;padding-bottom:8px;';
        normalized.forEach((emoji) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = emoji;
            b.style.cssText = 'height:34px;border:0;border-radius:8px;background:#2f2f2f;color:#fff;cursor:pointer;font-size:18px;';
            b.addEventListener('click', () => {
                input.value = emoji;
                topLine.style.background = guessColorFromEmoji(emoji);
                applyEmoji(emoji);
                closePanel();
            });
            grid.appendChild(b);
        });
        container.appendChild(grid);
    }

    function closeStatusBox() {
        const box = document.getElementById(STATUS_ID);
        if (!box) return;
        clearTimeout(statusHideTimer);
        clearTimeout(box._hideDisplayTimer || 0);
        box.style.opacity = '0';
        box._hideDisplayTimer = setTimeout(() => {
            box.style.display = 'none';
        }, 260);
    }

    function ensureStatusBox() {
        let box = document.getElementById(STATUS_ID);
        if (!box) {
            box = document.createElement('div');
            box.id = STATUS_ID;
            box.style.cssText = 'position:fixed;right:12px;bottom:12px;width:300px;min-height:0;max-height:74px;overflow:hidden;z-index:2147483647;background:rgba(235,235,235,0.96);color:#3f3f3f;border:1px solid rgba(120,120,120,0.35);border-radius:10px;padding:8px 30px 8px 10px;font:11px Consolas, monospace;box-shadow:0 4px 14px rgba(0,0,0,0.16);backdrop-filter:blur(3px);display:none;opacity:0;transition:opacity .25s ease;';

            const closeBtn = document.createElement('button');
            closeBtn.type = 'button';
            closeBtn.textContent = '×';
            closeBtn.setAttribute('aria-label', 'Infofenster schließen');
            closeBtn.style.cssText = 'position:absolute;top:4px;right:6px;width:18px;height:18px;border:0;border-radius:50%;background:transparent;color:#666;cursor:pointer;font:16px/16px Arial,sans-serif;padding:0;display:flex;align-items:center;justify-content:center;';
            closeBtn.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                closeStatusBox();
            });

            const content = document.createElement('div');
            content.setAttribute('data-status-content', '1');

            box.appendChild(closeBtn);
            box.appendChild(content);
            document.body.appendChild(box);
        }
        const content = box.querySelector('[data-status-content="1"]');
        if (content) content.innerHTML = debugLines.map(line => `<div>${line}</div>`).join('');
        return box;
    }

    function openPanel() {
        closePanel();
        const button = document.getElementById(BUTTON_ID);
        if (!button) return;
        const rect = button.getBoundingClientRect();
        let panel = document.getElementById(PANEL_ID);
        if (panel) panel.remove();
        panel = document.createElement('div');
        panel.id = PANEL_ID;
        panel.style.cssText = 'position:fixed;z-index:2147483647;width:320px;background:#1f1f1f;color:#fff;border:1px solid #444;border-radius:10px;padding:10px;box-shadow:0 10px 25px rgba(0,0,0,0.35);font:13px Arial,sans-serif;';

        const topLine = document.createElement('div');
        topLine.style.cssText = `height:4px;border-radius:6px 6px 0 0;background:${currentState.color || '#5b8def'};margin:-10px -10px 10px -10px;`;

        const title = document.createElement('div');
        title.textContent = 'Favicon pro Tab DEBUG';
        title.style.cssText = 'font-weight:bold;padding:4px 2px 10px 2px;';

        const info = document.createElement('div');
        info.textContent = 'Emoji per WIN + . wählen oder ein PNG/JPG-Logo hochladen.';
        info.style.cssText = 'color:#d0d0d0;line-height:1.4;padding:0 2px 8px 2px;';

        const input = document.createElement('input');
        input.type = 'text';
        input.placeholder = 'Hier Emoji einfügen';
        input.value = currentState.mode === 'emoji' ? currentState.emoji : '';
        input.maxLength = 8;
        input.style.cssText = 'width:100%;padding:8px 10px;border-radius:8px;border:1px solid #555;background:#2a2a2a;color:#fff;outline:none;margin-bottom:8px;';
        input.addEventListener('input', () => {
            const value = input.value.trim();
            if (value) topLine.style.background = guessColorFromEmoji(value);
        });

        const uploadLabel = document.createElement('label');
        uploadLabel.textContent = currentState.mode === 'image' && currentState.imageName ? `Aktuelles Logo: ${currentState.imageName}` : 'Logo auswählen (PNG/JPG)';
        uploadLabel.style.cssText = 'display:block;padding:8px 10px;border-radius:8px;border:1px dashed #666;background:#2a2a2a;color:#fff;cursor:pointer;margin-bottom:8px;';

        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '.png,.jpg,.jpeg,image/png,image/jpeg';
        fileInput.style.display = 'none';
        fileInput.addEventListener('change', () => {
            const file = fileInput.files && fileInput.files[0];
            if (!file) return;
            uploadLabel.textContent = `Aktuelles Logo: ${file.name}`;
            logStatus(`Datei gewählt: ${file.name}`);
            const reader = new FileReader();
            reader.onload = () => {
                topLine.style.background = '#5b8def';
                applyImage(reader.result, file.name);
            };
            reader.readAsDataURL(file);
        });
        uploadLabel.appendChild(fileInput);

        const inheritRow = document.createElement('label');
        inheritRow.style.cssText = 'display:flex;align-items:center;gap:8px;padding:4px 2px 10px 2px;color:#d0d0d0;cursor:pointer;';

        const inheritCheckbox = document.createElement('input');
        inheritCheckbox.type = 'checkbox';
        inheritCheckbox.checked = inheritToOpenedTabs;
        inheritCheckbox.addEventListener('change', () => {
            inheritToOpenedTabs = inheritCheckbox.checked;
            GM_setValue(INHERIT_KEY, inheritToOpenedTabs);
            logStatus(`Vererbung für geöffnete Links: ${inheritToOpenedTabs ? 'an' : 'aus'}`);
        });

        const inheritText = document.createElement('span');
        inheritText.textContent = 'Icon an aus diesem Tab geöffnete Links vererben';
        inheritText.style.cssText = 'font-size:12px;line-height:1.3;';
        inheritRow.append(inheritCheckbox, inheritText);

        const helper = document.createElement('div');
        helper.textContent = 'Neue Tabs erhalten fortlaufend 1️⃣, 2️⃣, 3️⃣, 4️⃣ usw. Aus diesem Tab geöffnete Links können weiter das gleiche Icon übernehmen.';
        helper.style.cssText = 'color:#bdbdbd;font-size:12px;line-height:1.4;padding:2px 2px 10px 2px;';

        const recentWrap = document.createElement('div');
        buildRecentGrid(recentWrap, input, topLine);

        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;gap:8px;padding-top:4px;';

        const applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.textContent = 'Emoji übernehmen';
        applyBtn.style.cssText = 'flex:1;padding:8px;border:0;border-radius:8px;background:#3a7afe;color:#fff;cursor:pointer;';
        applyBtn.addEventListener('click', () => {
            const value = input.value.trim();
            if (value) applyEmoji(value);
            closePanel();
        });

        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.textContent = 'Zurücksetzen';
        resetBtn.style.cssText = 'flex:1;padding:8px;border:0;border-radius:8px;background:#3a3a3a;color:#fff;cursor:pointer;';
        resetBtn.addEventListener('click', () => {
            clearState();
            currentState = createSequentialState();
            enforceFavicon();
            updateButton();
            updateColorBar();
            closePanel();
        });

        actions.append(applyBtn, resetBtn);
        panel.append(topLine, title, info, input, uploadLabel, inheritRow, helper, recentWrap, actions);
        document.body.appendChild(panel);

        const left = Math.max(8, Math.min(rect.right - panel.offsetWidth, window.innerWidth - panel.offsetWidth - 8));
        const top = Math.max(8, Math.min(rect.bottom + 8, window.innerHeight - panel.offsetHeight - 8));
        panel.style.left = `${left}px`;
        panel.style.top = `${top}px`;

        setTimeout(() => {
            input.focus();
            document.addEventListener('mousedown', handleOutside, true);
            document.addEventListener('keydown', handleEsc, true);
        }, 0);
    }

    function createButton() {
        if (document.getElementById(BUTTON_ID)) return;
        const button = document.createElement('button');
        button.id = BUTTON_ID;
        button.type = 'button';
        button.setAttribute('aria-label', 'Favicon auswählen');
        button.style.cssText = 'position:fixed;top:12px;right:12px;left:auto;bottom:auto;width:28px;height:28px;z-index:2147483647;border-radius:50%;border:1px solid rgba(255,255,255,0.2);background:rgba(32,32,32,0.82);color:#fff;font-size:16px;line-height:1;cursor:grab;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,0.28);backdrop-filter:blur(4px);padding:0;user-select:none;touch-action:none;';

        button.addEventListener('pointerdown', (event) => {
            const rect = button.getBoundingClientRect();
            dragState = {
                pointerId: event.pointerId,
                startX: event.clientX,
                startY: event.clientY,
                moved: false,
                rect,
                offsetX: event.clientX - rect.left,
                offsetY: event.clientY - rect.top
            };
            button.setPointerCapture(event.pointerId);
            button.style.cursor = 'grabbing';
        });

        button.addEventListener('pointermove', (event) => {
            if (!dragState || event.pointerId !== dragState.pointerId) return;
            const dx = Math.abs(event.clientX - dragState.startX);
            const dy = Math.abs(event.clientY - dragState.startY);
            if (dx > 3 || dy > 3) dragState.moved = true;
            if (!dragState.moved) return;
            const left = Math.min(window.innerWidth - dragState.rect.width - 4, Math.max(4, event.clientX - dragState.offsetX));
            const top = Math.min(window.innerHeight - dragState.rect.height - 4, Math.max(4, event.clientY - dragState.offsetY));
            button.style.left = `${left}px`;
            button.style.top = `${top}px`;
            button.style.right = 'auto';
            button.style.bottom = 'auto';
        });

        button.addEventListener('pointerup', (event) => {
            if (!dragState || event.pointerId !== dragState.pointerId) return;
            const wasDrag = dragState.moved;
            try { button.releasePointerCapture(event.pointerId); } catch (e) {}
            button.style.cursor = 'grab';
            dragState = null;
            if (wasDrag) {
                event.preventDefault();
                event.stopPropagation();
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            const panel = document.getElementById(PANEL_ID);
            if (panel) closePanel(); else openPanel();
        });

        button.addEventListener('pointercancel', (event) => {
            if (dragState && event.pointerId === dragState.pointerId) dragState = null;
            button.style.cursor = 'grab';
        });

        document.body.appendChild(button);
        updateButton();
    }

    function installOpenLinkInheritance() {
        document.addEventListener('click', (event) => {
            if (!inheritToOpenedTabs || !currentState.mode) return;
            if (event.defaultPrevented || event.button !== 0) return;
            const link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
            if (!link) return;
            const target = (link.getAttribute('target') || '').trim();
            if (target === '_blank' || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
                writePendingInheritance();
                clearPendingInheritanceSoon();
            }
        }, true);

        document.addEventListener('auxclick', (event) => {
            if (!inheritToOpenedTabs || !currentState.mode) return;
            if (event.button !== 1) return;
            const link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
            if (!link) return;
            writePendingInheritance();
            clearPendingInheritanceSoon();
        }, true);
    }

    function startHeartbeat() {
        if (heartbeat) clearInterval(heartbeat);
        heartbeat = setInterval(() => {
            if (getCurrentFaviconHref()) {
                logStatus('Heartbeat: prüfe Favicon erneut');
                enforceFavicon();
            }
        }, 1500);
    }

    function init() {
        recentList = normalizeRecentList(recentList);
        GM_setValue(RECENT_KEY, recentList);
        if (!currentState) {
            currentState = createSequentialState();
            store[tabId] = currentState;
            GM_setValue(STORAGE_KEY, store);
        }
        createButton();
        ensureStatusBox();
        const inheritedApplied = tryApplyInheritedState();
        if (!inheritedApplied) restoreState(); else enforceFavicon();
        watchHead();
        installOpenLinkInheritance();
        startHeartbeat();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }

    GM_registerMenuCommand('Favicon wählen', openPanel);
    GM_registerMenuCommand('Favicon zurücksetzen', () => {
        clearState();
        removeOwnFavicon();
        updateButton();
        updateColorBar();
    });
})();

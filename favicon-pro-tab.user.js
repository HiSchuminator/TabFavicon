// ==UserScript==
// @name         Favicon per Emoji oder Logo pro Tab v1.7
// @namespace    https://example.local/
// @version      1.7.2
// @description  Emoji oder Logo als Favicon pro Tab. v1.7: keine Endlosschleife mehr, Tab-Identität über Domainwechsel hinweg (GM_getTab), nur Top-Frame, Logos auf 64x64, Emoji als PNG, Oberfläche im Shadow-DOM.
// @match        *://*/*
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_getTab
// @grant        GM_saveTab
// @run-at       document-start
// ==/UserScript==

(function () {
    'use strict';

    const STORAGE_KEY = 'tabFaviconAssignments16Inherit';
    const URL_RESTORE_KEY = 'tabFaviconUrlRestore16Inherit';
    const TAB_ID_KEY = 'tabFaviconCurrentTabId16Inherit';
    const RECENT_KEY = 'tabFaviconRecentEmojiList16Inherit';
    const PINNED_KEY = 'tabFaviconPinnedEmojiList16Inherit';
    const PINNED_LOGOS_KEY = 'tabFaviconPinnedLogoList16Inherit';
    const PENDING_KEY = 'tabFaviconPendingInheritancePayload';
    const BUTTON_ID = 'tab-favicon-button-debug';
    const PANEL_ID = 'tab-favicon-panel-debug';
    const BAR_ID = 'tab-favicon-color-bar-debug';
    const HOST_ID = 'tab-favicon-shadow-host';
    const RECENT_LIMIT = 24;
    const PINNED_LIMIT = 12;
    const PINNED_LOGO_LIMIT = 6;
    const ICON_SIZE = 64;
    const TAB_MAX_AGE_MS = 30 * 24 * 3600 * 1000;
    const URL_MAX_AGE_MS = 90 * 24 * 3600 * 1000;
    const DAY_MS = 24 * 3600 * 1000;
    const DEFAULT_RECENTS = ['1️⃣','2️⃣','3️⃣','4️⃣','🟥','🟪','🤖','✅','⭐','📌','⚠️','🔒','📄','💼','🧠','🛠️','📬','🔖','🚩','📎','📁','📝','⏰','📚'];
    const DEFAULT_PINNED = ['1️⃣','2️⃣','3️⃣','4️⃣','🟥','🟪','🤖'];
    const EMPTY_STATE = () => ({ mode: '', emoji: '', color: '', imageData: '', imageName: '' });

    let store = {};
    let urlStore = {};
    let recentList = GM_getValue(RECENT_KEY, DEFAULT_RECENTS);
    let pinnedList = GM_getValue(PINNED_KEY, DEFAULT_PINNED);
    let pinnedLogos = GM_getValue(PINNED_LOGOS_KEY, []);
    let tabId = null;
    let currentState = EMPTY_STATE();

    const originalIconSnapshot = [];
    const emojiIconCache = new Map();
    let headObserver = null;
    let observedHead = null;
    let refreshTimer = null;
    let heartbeat = null;
    let dragState = null;
    let recentDragIndex = null;
    let pinnedDragIndex = null;
    let logoDragIndex = null;
    let initialized = false;

    /* ---------- Tab-Identität ---------- */

    function newTabId() {
        return 'tab-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    }

    // Fallback ohne GM_getTab: sessionStorage (pro Origin), danach window.name (bleibt über Domains erhalten).
    function fallbackTabId() {
        const prefix = '__tabFavicon:';
        let id = null;
        try { id = sessionStorage.getItem(TAB_ID_KEY); } catch (e) {}
        if (!id && typeof window.name === 'string' && window.name.indexOf(prefix) === 0) id = window.name.slice(prefix.length);
        if (!id) {
            id = newTabId();
            if (!window.name) window.name = prefix + id;
        }
        try { sessionStorage.setItem(TAB_ID_KEY, id); } catch (e) {}
        return id;
    }

    function loadTabId(callback) {
        let done = false;
        const finish = (id) => {
            if (done) return;
            done = true;
            callback(id);
        };
        if (typeof GM_getTab === 'function' && typeof GM_saveTab === 'function') {
            // GM_getTab: Objekt pro Browser-Tab, bleibt auch bei Navigation auf andere Domains erhalten.
            setTimeout(() => finish(fallbackTabId()), 1500);
            try {
                GM_getTab((tab) => {
                    tab = tab || {};
                    if (!tab.tabFaviconId) {
                        tab.tabFaviconId = newTabId();
                        GM_saveTab(tab);
                    }
                    finish(tab.tabFaviconId);
                });
            } catch (e) {
                finish(fallbackTabId());
            }
        } else {
            finish(fallbackTabId());
        }
    }

    /* ---------- Hilfen ---------- */

    function currentUrlKey() {
        return location.origin + location.pathname;
    }

    function urlKeyOf(href) {
        try {
            const u = new URL(href, location.href);
            return u.origin + u.pathname.replace(/\/+$/, '');
        } catch (e) {
            return '';
        }
    }

    function ensureHead() {
        return document.head || document.getElementsByTagName('head')[0] || document.documentElement;
    }

    // Button, Panel und Farbleiste liegen in einem Shadow-DOM: Seiten-CSS und Seiten-Skripte stören sie nicht.
    let shadowRoot = null;
    function getShadow() {
        if (shadowRoot && shadowRoot.host.isConnected) return shadowRoot;
        let host = document.getElementById(HOST_ID);
        if (!host) {
            host = document.createElement('div');
            host.id = HOST_ID;
            host.style.cssText = 'all:initial;position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;';
            (document.body || document.documentElement).appendChild(host);
        }
        shadowRoot = host.shadowRoot || host.attachShadow({ mode: 'open' });
        return shadowRoot;
    }

    function firstGrapheme(text) {
        const clean = String(text || '').trim();
        if (!clean) return '';
        if (typeof Intl !== 'undefined' && Intl.Segmenter) {
            const first = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(clean)[Symbol.iterator]().next();
            return first.done ? '' : first.value.segment;
        }
        return Array.from(clean)[0] || '';
    }

    function mimeFromDataUrl(href) {
        const match = /^data:([^;,]+)/.exec(href || '');
        return match ? match[1] : 'image/png';
    }

    function escapeXml(text) {
        return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function svgDataUrlFromEmoji(emoji) {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="white"/><text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle" font-size="44">${escapeXml(emoji)}</text></svg>`;
        return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
    }

    // PNG ist in allen Chromium-Oberflächen (Tab-Leiste, Seitenleiste) zuverlässiger als SVG.
    function emojiToIconUrl(emoji) {
        if (emojiIconCache.has(emoji)) return emojiIconCache.get(emoji);
        let url;
        try {
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = ICON_SIZE;
            const g = canvas.getContext('2d');
            g.fillStyle = '#ffffff';
            g.beginPath();
            if (g.roundRect) g.roundRect(0, 0, ICON_SIZE, ICON_SIZE, 12); else g.rect(0, 0, ICON_SIZE, ICON_SIZE);
            g.fill();
            g.font = '44px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillStyle = '#000000';
            g.fillText(emoji, ICON_SIZE / 2, ICON_SIZE / 2 + 3);
            url = canvas.toDataURL('image/png');
        } catch (e) {
            url = svgDataUrlFromEmoji(emoji);
        }
        emojiIconCache.set(emoji, url);
        return url;
    }

    function downscaleImage(dataUrl, callback) {
        const img = new Image();
        img.onload = () => {
            try {
                const w0 = img.naturalWidth || ICON_SIZE;
                const h0 = img.naturalHeight || ICON_SIZE;
                const scale = Math.min(ICON_SIZE / w0, ICON_SIZE / h0, 1);
                const w = Math.max(1, Math.round(w0 * scale));
                const h = Math.max(1, Math.round(h0 * scale));
                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = ICON_SIZE;
                canvas.getContext('2d').drawImage(img, Math.round((ICON_SIZE - w) / 2), Math.round((ICON_SIZE - h) / 2), w, h);
                callback(canvas.toDataURL('image/png'));
            } catch (e) {
                callback(dataUrl);
            }
        };
        img.onerror = () => callback(dataUrl);
        img.src = dataUrl;
    }

    function guessColorFromEmoji(emoji) {
        if (/1️⃣|2️⃣|3️⃣|4️⃣|🔵|💙|🌊|🌐/.test(emoji)) return '#3498db';
        if (/🟥|🚩|❤️|❌|❗/.test(emoji)) return '#e74c3c';
        if (/🟪|💜|🔮/.test(emoji)) return '#9b59b6';
        if (/🤖/.test(emoji)) return '#e91e63';
        if (/✅|🍀|🌿|🌱/.test(emoji)) return '#27ae60';
        if (/⭐|🌟|💛|☀️|💡/.test(emoji)) return '#f1c40f';
        if (/🔥|⚡|🍊|⏰/.test(emoji)) return '#f39c12';
        return '#5b8def';
    }

    /* ---------- Favicon setzen ---------- */

    function snapshotLink(link) {
        if (originalIconSnapshot.length >= 10) return;
        const rel = link.getAttribute('rel') || 'icon';
        const href = link.getAttribute('href') || '';
        if (originalIconSnapshot.some((item) => item.rel === rel && item.href === href)) return;
        originalIconSnapshot.push({
            rel,
            href,
            type: link.getAttribute('type') || '',
            sizes: link.getAttribute('sizes') || ''
        });
    }

    function pageIconLinks() {
        return document.querySelectorAll('link[rel~="icon"]:not([data-custom-favicon="1"])');
    }

    function restoreOriginalFavicons() {
        const head = ensureHead();
        document.querySelectorAll('link[data-custom-favicon="1"]').forEach((link) => link.remove());
        if (pageIconLinks().length) return;
        const items = originalIconSnapshot.length ? originalIconSnapshot : [{ rel: 'icon', href: '/favicon.ico', type: '', sizes: '' }];
        items.forEach((item) => {
            const link = document.createElement('link');
            link.setAttribute('rel', item.rel || 'icon');
            if (item.href) link.setAttribute('href', item.href);
            if (item.type) link.setAttribute('type', item.type);
            if (item.sizes) link.setAttribute('sizes', item.sizes);
            head.appendChild(link);
        });
    }

    function getCurrentFaviconHref() {
        if (currentState.mode === 'emoji' && currentState.emoji) return emojiToIconUrl(currentState.emoji);
        if (currentState.mode === 'image' && currentState.imageData) return currentState.imageData;
        return '';
    }

    // Idempotent: schreibt nur, wenn sich wirklich etwas ändert -> löst keine Observer-Schleife aus.
    function enforceFavicon() {
        const href = getCurrentFaviconHref();
        if (!href) return;
        const head = ensureHead();

        // Fremde Favicons merken (für "Zurücksetzen") und entfernen.
        pageIconLinks().forEach((link) => {
            snapshotLink(link);
            link.remove();
        });

        // Überzählige eigene Links entfernen, genau einen behalten.
        const own = document.querySelectorAll('link[data-custom-favicon="1"]');
        for (let i = 1; i < own.length; i++) own[i].remove();
        let link = own[0];
        if (!link) {
            link = document.createElement('link');
            link.setAttribute('data-custom-favicon', '1');
            link.setAttribute('rel', 'icon');
        }
        const typeValue = mimeFromDataUrl(href);
        if (link.getAttribute('type') !== typeValue) link.setAttribute('type', typeValue);
        if (link.getAttribute('href') !== href) link.setAttribute('href', href);
        if (link.parentNode !== head) head.appendChild(link);

        updateButton();
        updateColorBar();
    }

    function scheduleEnforce() {
        if (!getCurrentFaviconHref()) return;
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(enforceFavicon, 100);
    }

    function watchHead() {
        const head = ensureHead();
        if (!head || observedHead === head) return;
        if (headObserver) headObserver.disconnect();
        observedHead = head;
        headObserver = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                if (mutation.type === 'childList') {
                    const touchedForeignIcon = [...mutation.addedNodes, ...mutation.removedNodes].some((node) =>
                        node.nodeType === 1 && node.matches && node.matches('link[rel~="icon"]') && !node.hasAttribute('data-custom-favicon'));
                    if (touchedForeignIcon) { scheduleEnforce(); return; }
                } else if (mutation.type === 'attributes') {
                    const target = mutation.target;
                    if (target.matches && target.matches('link[rel~="icon"]') && !target.hasAttribute('data-custom-favicon')) {
                        scheduleEnforce();
                        return;
                    }
                }
            }
        });
        headObserver.observe(head, { childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'rel'] });
    }

    // Langsamer Sicherheitsnetz-Takt (nur falls <head> ersetzt wurde); schreibt nichts, wenn alles passt.
    function startHeartbeat() {
        if (heartbeat) clearInterval(heartbeat);
        heartbeat = setInterval(() => {
            watchHead();
            createButton();
            if (getCurrentFaviconHref()) enforceFavicon();
        }, 10000);
    }

    /* ---------- Listen (Emoji / Logos) ---------- */

    function normalizeList(list, fallback, limit) {
        const unique = [];
        for (const item of list || []) {
            const clean = String(item || '').trim();
            if (clean && !unique.includes(clean)) unique.push(clean);
            if (unique.length >= limit) break;
        }
        if (fallback && fallback.length) {
            for (const fill of fallback) {
                const clean = String(fill || '').trim();
                if (!clean || unique.includes(clean)) continue;
                unique.push(clean);
                if (unique.length >= limit) break;
            }
        }
        return unique.slice(0, limit);
    }

    function normalizeRecentList(list) { return normalizeList(list, DEFAULT_RECENTS, RECENT_LIMIT); }
    function normalizePinnedList(list) { return normalizeList(list, DEFAULT_PINNED, PINNED_LIMIT); }

    function normalizePinnedLogos(list) {
        const unique = [];
        for (const item of list || []) {
            if (!item || !item.imageData) continue;
            if (!unique.some((entry) => entry.imageData === item.imageData)) unique.push(item);
            if (unique.length >= PINNED_LOGO_LIMIT) break;
        }
        return unique;
    }

    function saveLists() {
        recentList = normalizeRecentList(recentList.filter((item) => !pinnedList.includes(item)));
        pinnedList = normalizePinnedList(pinnedList);
        pinnedLogos = normalizePinnedLogos(pinnedLogos);
        GM_setValue(RECENT_KEY, recentList);
        GM_setValue(PINNED_KEY, pinnedList);
        GM_setValue(PINNED_LOGOS_KEY, pinnedLogos);
    }

    function rememberRecentEmoji(emoji) {
        const clean = String(emoji || '').trim();
        if (!clean || pinnedList.includes(clean)) return;
        recentList = normalizeRecentList([clean, ...recentList.filter((item) => item !== clean)]).slice(0, RECENT_LIMIT);
        saveLists();
    }

    function pinEmoji(emoji) {
        const clean = String(emoji || '').trim();
        if (!clean || pinnedList.includes(clean)) return;
        pinnedList = [clean, ...pinnedList.filter((item) => item !== clean)].slice(0, PINNED_LIMIT);
        recentList = recentList.filter((item) => item !== clean);
        saveLists();
    }

    function unpinEmoji(emoji) {
        const clean = String(emoji || '').trim();
        if (!clean) return;
        pinnedList = pinnedList.filter((item) => item !== clean);
        recentList = normalizeRecentList([clean, ...recentList]);
        saveLists();
    }

    function pinCurrentLogo() {
        if (currentState.mode !== 'image' || !currentState.imageData) return;
        const entry = { imageData: currentState.imageData, imageName: currentState.imageName || 'Logo', color: currentState.color || '#5b8def' };
        pinnedLogos = [entry, ...pinnedLogos.filter((item) => item.imageData !== entry.imageData)].slice(0, PINNED_LOGO_LIMIT);
        saveLists();
    }

    function removePinnedLogo(imageData) {
        pinnedLogos = pinnedLogos.filter((item) => item.imageData !== imageData);
        saveLists();
    }

    function moveInList(list, fromIndex, toIndex) {
        if (fromIndex === toIndex || fromIndex == null || toIndex == null) return;
        const item = list.splice(fromIndex, 1)[0];
        list.splice(toIndex, 0, item);
        saveLists();
    }

    function moveRecentEmoji(from, to) { moveInList(recentList, from, to); }
    function movePinnedEmoji(from, to) { moveInList(pinnedList, from, to); }
    function movePinnedLogo(from, to) { moveInList(pinnedLogos, from, to); }

    /* ---------- Zustand speichern ---------- */

    // Vor jedem Schreiben neu laden, damit parallele Tabs sich nicht gegenseitig überschreiben.
    function saveUrlRestore(state) {
        if (!state || !state.mode) return;
        urlStore = GM_getValue(URL_RESTORE_KEY, {});
        urlStore[currentUrlKey()] = Object.assign(JSON.parse(JSON.stringify(state)), { ts: Date.now() });
        GM_setValue(URL_RESTORE_KEY, urlStore);
    }

    function removeUrlRestore() {
        urlStore = GM_getValue(URL_RESTORE_KEY, {});
        delete urlStore[currentUrlKey()];
        GM_setValue(URL_RESTORE_KEY, urlStore);
    }

    function saveState(state) {
        if (!tabId) return;
        state = Object.assign({}, state, { ts: Date.now() });
        store = GM_getValue(STORAGE_KEY, {});
        store[tabId] = state;
        GM_setValue(STORAGE_KEY, store);
        currentState = state;
        saveUrlRestore(state);
    }

    function clearState() {
        if (tabId) {
            store = GM_getValue(STORAGE_KEY, {});
            delete store[tabId];
            GM_setValue(STORAGE_KEY, store);
        }
        currentState = EMPTY_STATE();
        removeUrlRestore();
    }

    function pruneStores() {
        const now = Date.now();
        let changed = false;
        store = GM_getValue(STORAGE_KEY, {});
        for (const key of Object.keys(store)) {
            const entry = store[key];
            if (!entry || !entry.ts) { if (entry) { entry.ts = now; changed = true; } continue; }
            if (key !== tabId && now - entry.ts > TAB_MAX_AGE_MS) { delete store[key]; changed = true; }
        }
        if (tabId && store[tabId] && store[tabId].mode && now - (store[tabId].ts || 0) > DAY_MS) {
            store[tabId].ts = now;
            changed = true;
        }
        if (changed) GM_setValue(STORAGE_KEY, store);

        let urlChanged = false;
        urlStore = GM_getValue(URL_RESTORE_KEY, {});
        for (const key of Object.keys(urlStore)) {
            const entry = urlStore[key];
            if (!entry || !entry.ts) { if (entry) { entry.ts = now; urlChanged = true; } continue; }
            if (now - entry.ts > URL_MAX_AGE_MS) { delete urlStore[key]; urlChanged = true; }
        }
        if (urlChanged) GM_setValue(URL_RESTORE_KEY, urlStore);
    }

    function removeOwnFavicon() {
        restoreOriginalFavicons();
    }

    /* ---------- Farbleiste & Button ---------- */

    function ensureColorBar() {
        let bar = getShadow().getElementById(BAR_ID);
        if (!bar) {
            bar = document.createElement('div');
            bar.id = BAR_ID;
            bar.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:3px;z-index:2147483646;pointer-events:none;display:none;box-shadow:0 0 8px rgba(0,0,0,0.18);';
            getShadow().appendChild(bar);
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

    function updateButton() {
        const button = getShadow().getElementById(BUTTON_ID);
        if (!button) return;
        if (currentState.mode === 'emoji' && currentState.emoji) button.textContent = currentState.emoji;
        else if (currentState.mode === 'image' && currentState.imageData) button.textContent = '🖼️';
        else button.textContent = '🙂';
        button.title = currentState.mode === 'image' ? `Logo-Favicon: ${currentState.imageName || 'Bild'}` : currentState.emoji ? `Favicon-Emoji: ${currentState.emoji}` : 'Favicon wählen';
        button.style.background = currentState.color || 'rgba(32,32,32,0.82)';
    }

    /* ---------- Vererbung bei Mittelklick ---------- */

    function setPendingInheritance(link) {
        if (!currentState || !currentState.mode || !link) return;
        try {
            const targetUrl = new URL(link.href, location.href).href;
            GM_setValue(PENDING_KEY, {
                state: JSON.parse(JSON.stringify(currentState)),
                targetUrl,
                sourceUrl: location.href,
                ts: Date.now(),
                sourceTabId: tabId
            });
        } catch (error) {}
    }

    function tryApplyPendingInheritance() {
        try {
            const pending = GM_getValue(PENDING_KEY, null);
            if (!pending || !pending.state || !pending.ts) return false;
            const age = Date.now() - pending.ts;
            if (age > 15000) {
                GM_setValue(PENDING_KEY, null);
                return false;
            }
            if (pending.sourceTabId === tabId) return false;
            if (currentState && currentState.mode) return false;
            // Ziel passt: gleiche Origin + Pfad, oder (bei Redirects) kurz nach dem Klick mit passendem Referrer.
            const sameTarget = !pending.targetUrl || urlKeyOf(pending.targetUrl) === urlKeyOf(location.href);
            const redirected = age < 5000 && pending.sourceUrl && document.referrer === pending.sourceUrl;
            if (!sameTarget && !redirected) return false;
            saveState(pending.state);
            enforceFavicon();
            GM_setValue(PENDING_KEY, null);
            return true;
        } catch (error) {
            return false;
        }
    }

    function installMiddleClickInheritance() {
        document.addEventListener('auxclick', (event) => {
            if (event.button !== 1) return;
            const link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
            if (!link) return;
            setPendingInheritance(link);
        }, true);
    }

    /* ---------- Anwenden ---------- */

    function applyEmoji(emoji) {
        const cleanEmoji = firstGrapheme(emoji);
        if (!cleanEmoji) return;
        const color = guessColorFromEmoji(cleanEmoji);
        saveState({ mode: 'emoji', emoji: cleanEmoji, color, imageData: '', imageName: '' });
        rememberRecentEmoji(cleanEmoji);
        enforceFavicon();
    }

    function applyImage(dataUrl, fileName) {
        if (!dataUrl) return;
        saveState({ mode: 'image', emoji: '', color: '#5b8def', imageData: dataUrl, imageName: fileName || 'Logo' });
        enforceFavicon();
    }

    function applyPinnedLogo(entry) {
        if (!entry || !entry.imageData) return;
        saveState({ mode: 'image', emoji: '', color: entry.color || '#5b8def', imageData: entry.imageData, imageName: entry.imageName || 'Logo' });
        enforceFavicon();
    }

    function restoreState() {
        if (tryApplyPendingInheritance()) return;
        const remembered = urlStore[currentUrlKey()];
        if (!currentState.mode && remembered && remembered.mode) {
            saveState(remembered);
        }
        if (!getCurrentFaviconHref()) {
            updateButton();
            updateColorBar();
            return;
        }
        enforceFavicon();
    }

    /* ---------- Panel ---------- */

    function closePanel() {
        const panel = getShadow().getElementById(PANEL_ID);
        if (panel) panel.remove();
        document.removeEventListener('mousedown', handleOutside, true);
        document.removeEventListener('keydown', handleEsc, true);
    }

    function handleOutside(event) {
        const panel = getShadow().getElementById(PANEL_ID);
        if (!panel) return;
        const path = event.composedPath ? event.composedPath() : [];
        const button = getShadow().getElementById(BUTTON_ID);
        if (path.includes(panel) || (button && path.includes(button))) return;
        closePanel();
    }

    function handleEsc(event) {
        if (event.key === 'Escape') closePanel();
    }

    function attachDragHandlers(b, getIndex, setIndex, onMove) {
        b.addEventListener('dragstart', (event) => {
            setIndex(Number(b.dataset.index));
            b.style.opacity = '0.45';
            if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
        });
        b.addEventListener('dragend', () => {
            setIndex(null);
            b.style.opacity = '1';
            openPanel();
        });
        b.addEventListener('dragover', (event) => {
            event.preventDefault();
            b.style.outline = '2px solid #6aa9ff';
        });
        b.addEventListener('dragleave', () => { b.style.outline = 'none'; });
        b.addEventListener('drop', (event) => {
            event.preventDefault();
            b.style.outline = 'none';
            onMove(getIndex(), Number(b.dataset.index));
        });
    }

    function createEmojiTile(emoji, index, type, input, topLine) {
        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:relative;';

        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = emoji;
        b.draggable = true;
        b.dataset.index = String(index);
        b.style.cssText = 'width:100%;height:34px;border:0;border-radius:8px;background:#2f2f2f;color:#fff;cursor:grab;font-size:18px;';
        b.addEventListener('click', () => {
            input.value = emoji;
            topLine.style.background = guessColorFromEmoji(emoji);
            applyEmoji(emoji);
            closePanel();
        });

        if (type === 'pinned') {
            attachDragHandlers(b, () => pinnedDragIndex, (v) => { pinnedDragIndex = v; }, movePinnedEmoji);
        } else {
            attachDragHandlers(b, () => recentDragIndex, (v) => { recentDragIndex = v; }, moveRecentEmoji);
        }

        const pinBtn = document.createElement('button');
        pinBtn.type = 'button';
        pinBtn.textContent = type === 'pinned' ? '📍' : '📌';
        pinBtn.title = type === 'pinned' ? 'Icon lösen' : 'Icon anpinnen';
        pinBtn.style.cssText = 'position:absolute;right:-4px;top:-4px;width:18px;height:18px;border:0;border-radius:50%;background:#111;color:#fff;font-size:11px;cursor:pointer;display:flex;align-items:center;justify-content:center;';
        pinBtn.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (type === 'pinned') unpinEmoji(emoji); else pinEmoji(emoji);
            openPanel();
        });

        wrap.appendChild(b);
        wrap.appendChild(pinBtn);
        return wrap;
    }

    function createLogoTile(entry, index) {
        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:relative;';

        const b = document.createElement('button');
        b.type = 'button';
        b.draggable = true;
        b.dataset.index = String(index);
        b.title = entry.imageName || 'Logo';
        b.style.cssText = 'width:100%;height:42px;border:0;border-radius:8px;background:#2f2f2f;cursor:grab;display:flex;align-items:center;justify-content:center;padding:4px;';
        const img = document.createElement('img');
        img.src = entry.imageData;
        img.alt = entry.imageName || 'Logo';
        img.style.cssText = 'max-width:26px;max-height:26px;display:block;';
        b.appendChild(img);
        b.addEventListener('click', () => {
            applyPinnedLogo(entry);
            closePanel();
        });

        attachDragHandlers(b, () => logoDragIndex, (v) => { logoDragIndex = v; }, movePinnedLogo);

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.textContent = '✕';
        deleteBtn.title = 'Logo löschen';
        deleteBtn.style.cssText = 'position:absolute;right:-4px;top:-4px;width:18px;height:18px;border:0;border-radius:50%;background:#7a1f1f;color:#fff;font-size:11px;cursor:pointer;display:flex;align-items:center;justify-content:center;';
        deleteBtn.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            removePinnedLogo(entry.imageData);
            openPanel();
        });

        wrap.appendChild(b);
        wrap.appendChild(deleteBtn);
        return wrap;
    }

    function buildEmojiSection(container, titleText, items, type, input, topLine) {
        const title = document.createElement('div');
        title.textContent = titleText;
        title.style.cssText = 'font-weight:bold;color:#d8d8d8;padding:2px 2px 8px 2px;';
        container.appendChild(title);

        if (!items.length) {
            const empty = document.createElement('div');
            empty.textContent = type === 'pinned' ? 'Noch keine Icons angepinnt.' : 'Keine Vorschläge vorhanden.';
            empty.style.cssText = 'color:#9c9c9c;font-size:12px;padding:0 2px 10px 2px;';
            container.appendChild(empty);
            return;
        }

        const grid = document.createElement('div');
        grid.style.cssText = 'display:grid;grid-template-columns:repeat(6,1fr);gap:6px;padding-bottom:10px;';
        items.forEach((emoji, index) => grid.appendChild(createEmojiTile(emoji, index, type, input, topLine)));
        container.appendChild(grid);
    }

    function buildLogoSection(container) {
        const title = document.createElement('div');
        title.textContent = 'Angepinnte Logos';
        title.style.cssText = 'font-weight:bold;color:#d8d8d8;padding:2px 2px 8px 2px;';
        container.appendChild(title);

        const helper = document.createElement('div');
        helper.textContent = 'Das aktuell geladene Logo können Sie per Knopf darunter hier fest anheften.';
        helper.style.cssText = 'color:#9c9c9c;font-size:12px;padding:0 2px 8px 2px;';
        container.appendChild(helper);

        if (!pinnedLogos.length) {
            const empty = document.createElement('div');
            empty.textContent = 'Noch keine Logos angepinnt.';
            empty.style.cssText = 'color:#9c9c9c;font-size:12px;padding:0 2px 10px 2px;';
            container.appendChild(empty);
            return;
        }

        const grid = document.createElement('div');
        grid.style.cssText = 'display:grid;grid-template-columns:repeat(6,1fr);gap:6px;padding-bottom:10px;';
        pinnedLogos.forEach((entry, index) => grid.appendChild(createLogoTile(entry, index)));
        container.appendChild(grid);
    }

    function openPanel() {
        closePanel();
        const button = getShadow().getElementById(BUTTON_ID);
        if (!button) return;
        const rect = button.getBoundingClientRect();
        const panel = document.createElement('div');
        panel.id = PANEL_ID;
        panel.style.cssText = 'position:fixed;z-index:2147483647;width:340px;max-height:82vh;overflow:auto;background:#1f1f1f;color:#fff;border:1px solid #444;border-radius:10px;padding:10px;box-shadow:0 10px 25px rgba(0,0,0,0.35);font:13px Arial,sans-serif;';

        const topLine = document.createElement('div');
        topLine.style.cssText = `height:4px;border-radius:6px 6px 0 0;background:${currentState.color || '#5b8def'};margin:-10px -10px 10px -10px;`;

        const title = document.createElement('div');
        title.textContent = 'Favicon pro Tab';
        title.style.cssText = 'font-weight:bold;padding:4px 2px 10px 2px;';

        const info = document.createElement('div');
        info.textContent = 'Mittelklick auf einen Link vererbt das aktuelle Icon oder Logo an das neu geöffnete Tab. Angepinnte Icons und Logos stehen in eigenen Zeilen.';
        info.style.cssText = 'color:#d0d0d0;line-height:1.4;padding:0 2px 8px 2px;';

        const input = document.createElement('input');
        input.type = 'text';
        input.placeholder = 'Hier Emoji einfügen';
        input.value = currentState.mode === 'emoji' ? currentState.emoji : '';
        input.maxLength = 16;
        input.style.cssText = 'width:100%;padding:8px 10px;border-radius:8px;border:1px solid #555;background:#2a2a2a;color:#fff;outline:none;margin-bottom:8px;box-sizing:border-box;';
        input.addEventListener('input', () => {
            const value = firstGrapheme(input.value);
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
            const reader = new FileReader();
            reader.onload = () => {
                downscaleImage(reader.result, (smallUrl) => {
                    topLine.style.background = '#5b8def';
                    applyImage(smallUrl, file.name);
                    openPanel();
                });
            };
            reader.readAsDataURL(file);
        });
        uploadLabel.appendChild(fileInput);

        const pinLogoBtn = document.createElement('button');
        pinLogoBtn.type = 'button';
        pinLogoBtn.textContent = 'Aktuelles Logo anpinnen';
        pinLogoBtn.style.cssText = 'width:100%;padding:8px;border:0;border-radius:8px;background:#3b5d3d;color:#fff;cursor:pointer;margin-bottom:10px;';
        pinLogoBtn.disabled = !(currentState.mode === 'image' && currentState.imageData);
        pinLogoBtn.style.opacity = pinLogoBtn.disabled ? '0.55' : '1';
        pinLogoBtn.addEventListener('click', () => {
            pinCurrentLogo();
            openPanel();
        });

        const pinnedWrap = document.createElement('div');
        buildEmojiSection(pinnedWrap, 'Angepinnte Icons', pinnedList, 'pinned', input, topLine);

        const recentWrap = document.createElement('div');
        buildEmojiSection(recentWrap, 'Weitere Vorschläge', recentList, 'recent', input, topLine);

        const logoWrap = document.createElement('div');
        buildLogoSection(logoWrap);

        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;gap:8px;padding-top:4px;';

        const applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.textContent = 'Emoji übernehmen';
        applyBtn.style.cssText = 'flex:1;padding:8px;border:0;border-radius:8px;background:#3a7afe;color:#fff;cursor:pointer;';
        applyBtn.addEventListener('click', () => {
            const value = firstGrapheme(input.value);
            if (value) applyEmoji(value);
            closePanel();
        });

        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.textContent = 'Zurücksetzen';
        resetBtn.style.cssText = 'flex:1;padding:8px;border:0;border-radius:8px;background:#3a3a3a;color:#fff;cursor:pointer;';
        resetBtn.addEventListener('click', () => {
            resetFavicon();
            closePanel();
        });

        actions.append(applyBtn, resetBtn);

        const reloadBtn = document.createElement('button');
        reloadBtn.type = 'button';
        reloadBtn.textContent = 'Zurücksetzen und Seite neu laden';
        reloadBtn.title = 'Entfernt das eigene Favicon und lädt die Seite neu, damit der Tab wieder mit dem Original-Favicon startet.';
        reloadBtn.style.cssText = 'width:100%;margin-top:8px;padding:8px;border:0;border-radius:8px;background:#7a3b1f;color:#fff;cursor:pointer;';
        reloadBtn.addEventListener('click', resetAndReload);

        panel.append(topLine, title, info, input, uploadLabel, pinLogoBtn, pinnedWrap, recentWrap, logoWrap, actions, reloadBtn);
        getShadow().appendChild(panel);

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

    function resetFavicon() {
        clearState();
        removeOwnFavicon();
        updateButton();
        updateColorBar();
    }

    // Löscht Emoji/Logo, die Vererbung und den URL-Merker und lädt die Seite neu,
    // damit der Tab wieder komplett mit dem Original-Favicon der Seite startet.
    function resetAndReload() {
        clearState();
        GM_setValue(PENDING_KEY, null);
        removeOwnFavicon();
        closePanel();
        location.reload();
    }

    function createButton() {
        if (getShadow().getElementById(BUTTON_ID)) return;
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
            event.preventDefault();
            event.stopPropagation();
            if (wasDrag) return;
            const panel = getShadow().getElementById(PANEL_ID);
            if (panel) closePanel(); else openPanel();
        });

        button.addEventListener('pointercancel', (event) => {
            if (dragState && event.pointerId === dragState.pointerId) dragState = null;
            button.style.cursor = 'grab';
        });

        getShadow().appendChild(button);
        updateButton();
    }

    /* ---------- Start ---------- */

    function init() {
        if (initialized) return;
        initialized = true;
        recentList = normalizeRecentList(recentList);
        pinnedList = normalizePinnedList(pinnedList);
        pinnedLogos = normalizePinnedLogos(pinnedLogos);
        saveLists();
        pruneStores();
        currentState = store[tabId] || EMPTY_STATE();
        createButton();
        restoreState();
        watchHead();
        installMiddleClickInheritance();
        startHeartbeat();

        GM_registerMenuCommand('Favicon wählen', openPanel);
        GM_registerMenuCommand('Favicon zurücksetzen', resetFavicon);
        GM_registerMenuCommand('Favicon zurücksetzen und Seite neu laden', resetAndReload);
    }

    loadTabId((id) => {
        tabId = id;
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', init, { once: true });
        } else {
            init();
        }
    });
})();

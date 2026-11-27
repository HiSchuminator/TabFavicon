'use strict';

// Service Worker: kennt die Tab-ID, vererbt Icons an neue Tabs, räumt auf.

const TAB_PREFIX = 'tab:';
const URL_PREFIX = 'url:';
const URL_MAX_AGE_MS = 90 * 24 * 3600 * 1000;
const MENU_INHERIT = 'inherit';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.type === 'getTabId') {
    sendResponse({ tabId: sender.tab ? sender.tab.id : null });
  }
});

// Vererbung: Tabs, die aus einem Tab heraus geöffnet werden (Mittelklick, Strg+Klick, target=_blank),
// haben openerTabId. Der Zustand des Ursprungs-Tabs wird kopiert.
chrome.tabs.onCreated.addListener(async (tab) => {
  try {
    if (!tab.openerTabId) return;
    const { inherit } = await chrome.storage.local.get('inherit');
    if (inherit === false) return;
    const openerKey = TAB_PREFIX + tab.openerTabId;
    const data = await chrome.storage.local.get(openerKey);
    const state = data[openerKey];
    if (!state || !state.mode) return;
    await chrome.storage.local.set({ [TAB_PREFIX + tab.id]: Object.assign({}, state, { ts: Date.now() }) });
  } catch (e) {}
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.local.remove(TAB_PREFIX + tabId).catch(() => {});
});

// Symbol anklicken: Fenster im Tab öffnen/schließen.
chrome.action.onClicked.addListener((tab) => {
  if (!tab || tab.id == null) return;
  chrome.tabs.sendMessage(tab.id, { type: 'togglePanel' }).catch(() => {});
});

function createMenu() {
  chrome.contextMenus.removeAll(() => {
    chrome.storage.local.get('inherit').then(({ inherit }) => {
      chrome.contextMenus.create({
        id: MENU_INHERIT,
        title: 'Icon an neue, aus diesem Tab geöffnete Tabs vererben',
        type: 'checkbox',
        checked: inherit !== false,
        contexts: ['action']
      });
    });
  });
}

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === MENU_INHERIT) {
    chrome.storage.local.set({ inherit: !!info.checked });
  }
});

// Tab-IDs gelten nur pro Browser-Sitzung. Beim Start verwaiste Einträge löschen, alte URL-Merker aufräumen.
async function cleanup(clearAllTabs) {
  try {
    const all = await chrome.storage.local.get(null);
    const now = Date.now();
    const openIds = new Set((await chrome.tabs.query({})).map((t) => String(t.id)));
    const remove = [];
    for (const key of Object.keys(all)) {
      if (key.startsWith(TAB_PREFIX)) {
        if (clearAllTabs || !openIds.has(key.slice(TAB_PREFIX.length))) remove.push(key);
      } else if (key.startsWith(URL_PREFIX)) {
        const entry = all[key];
        if (!entry || !entry.ts || now - entry.ts > URL_MAX_AGE_MS) remove.push(key);
      }
    }
    if (remove.length) await chrome.storage.local.remove(remove);
  } catch (e) {}
}

chrome.runtime.onInstalled.addListener(() => {
  createMenu();
  cleanup(false);
});

chrome.runtime.onStartup.addListener(() => {
  createMenu();
  cleanup(true);
});

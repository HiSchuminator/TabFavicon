# Favicon pro Tab - Version 2 (Browser-Erweiterung)

Manifest-V3-Erweiterung für Chromium-Browser (Chrome, Edge, Comet, Brave, Opera ...). Portiert aus dem Userscript (Version 1, Stand 1.7.2).

## Installation (ohne Store)
1. ZIP von der [Release-Seite](https://github.com/HiSchuminator/TabFavicon/releases/latest) herunterladen und an einen festen Ort entpacken (alternativ das Repo klonen und den Ordner `v2-extension` verwenden).
2. Erweiterungsseite öffnen: `chrome://extensions` (Comet: `comet://extensions`, Edge: `edge://extensions`).
3. **Entwicklermodus** einschalten (Comet/Chrome: oben rechts; Edge: linke Seitenleiste).
4. **Entpackte Erweiterung laden** wählen und den Ordner `v2-extension` (mit der `manifest.json`) auswählen.
5. Das Erweiterungs-Symbol (Smiley) in der Symbolleiste anheften: Puzzle-Symbol anklicken und bei "Favicon pro Tab" die Stecknadel wählen.
6. Eine Webseite neu laden und das Smiley-Symbol anklicken: Das Fenster klappt oben rechts auf.

Hinweis: Wenn das Userscript aus Version 1 noch aktiv ist, in Tampermonkey deaktivieren, sonst gibt es zwei Knöpfe.

## Bedienung
- Erweiterungs-Symbol (Smiley) in der Symbolleiste anklicken, Emoji wählen oder eigenes eintragen, oder ein Logo (PNG/JPG) hochladen.
- Emojis und Logos lassen sich anpinnen und per Ziehen sortieren.
- **Zurücksetzen** stellt das Original-Favicon wieder her, **Zurücksetzen und Seite neu laden** lädt zusätzlich die Seite neu.
- **Vererbung:** Tabs, die aus einem Tab heraus geöffnet werden (Mittelklick, Strg+Klick, target=_blank), erhalten dessen Icon. Abschaltbar per Rechtsklick auf das Erweiterungs-Symbol.

## Aufbau
- `manifest.json` - Manifest V3, Rechte: `storage`, `unlimitedStorage`, `contextMenus`
- `background.js` - Service Worker: Tab-ID, Vererbung (`tabs.onCreated`), Aufräumen, Rechtsklick-Menü
- `content.js` - Seite: Favicon setzen, Fenster (Shadow-DOM, wird über das Symbol geöffnet), Farbleiste
- `icons/` - Erweiterungs-Symbole

## Unterschiede zu Version 1
- Tab-ID vom Service Worker, bleibt über Domainwechsel stabil, keine Abhängigkeit von Tampermonkey
- Speicher in `chrome.storage.local`, ein Schlüssel pro Tab bzw. URL
- Vererbung im Hintergrund statt per Klick-Erkennung
- Tab-Einträge werden beim Schließen des Tabs gelöscht; beim Browserstart werden alle Tab-Einträge verworfen (Tab-IDs gelten nur pro Sitzung), URL-Merker nach 90 Tagen
- Läuft nicht auf Browser-Seiten wie `chrome://` und nicht auf `file://`

## Bekannte Grenzen
- Nach einem Browserneustart behält ein Tab sein Icon nur, wenn für dessen URL (Origin + Pfad) ein Merker existiert.
- Die Erweiterung ist noch nicht im Chrome Web Store veröffentlicht.

## Versionshistorie
- 2.1.0: Kein Knopf mehr als Overlay auf der Webseite. Das Fenster öffnet sich über das Erweiterungs-Symbol in der Symbolleiste (oben rechts im Browser).
- 2.0.1: Icon wird nach Tab-Aktivierung, Seitenwechsel und Laden der Seite aktiv neu gesetzt, Kontrolle alle 3 Sekunden (gegen zurückspringendes Original-Icon in Comet)
- 2.0.0: Erste Version als Erweiterung

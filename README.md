# Favicon pro Tab (Version 1)

## Kurzbeschreibung
Dieses Userscript gibt jedem Browser-Tab ein eigenes Favicon (Emoji oder eigenes Logo), damit Sie viele geöffnete Tabs schneller unterscheiden können. Neue Tabs starten automatisch mit 1️⃣, 2️⃣, 3️⃣ usw.

## Funktionen
- Runder Knopf oben rechts auf jeder Webseite (verschiebbar per Ziehen)
- Emoji als Favicon: aus 24 Vorschlägen wählen oder eigenes Emoji einfügen (Windows: Windows-Taste + Punkt)
- Eigenes Logo als Favicon (PNG oder JPG hochladen)
- Neue Tabs erhalten automatisch fortlaufend 1️⃣, 2️⃣, 3️⃣ ...
- Optional: Icon an Links vererben, die aus diesem Tab in neuen Tabs geöffnet werden
- Schmaler Farbbalken am oberen Seitenrand passend zum Emoji
- Kleines Infofenster unten rechts zeigt kurz, was das Skript tut (schließbar)
- Zurücksetzen über Panel oder Tampermonkey-Menü
- Favicon wird dauerhaft nachgesetzt, falls die Webseite es überschreibt

## Installation (ohne Vorkenntnisse)
1. Tampermonkey im Browser installieren (Chrome Web Store, auch in Edge und Comet nutzbar).
2. Auf das Tampermonkey-Symbol klicken, dann "Neues Skript erstellen".
3. Den Beispieltext im Editor komplett löschen.
4. Datei favicon-pro-tab.user.js mit dem Editor öffnen, alles kopieren und einfügen.
5. Mit Strg + S speichern.
6. Eine Webseite neu laden. Oben rechts erscheint ein runder Knopf mit 1️⃣.

## Bedienung
1. Auf den runden Knopf klicken.
2. Emoji aus dem Raster wählen oder eigenes eintragen und "Emoji übernehmen" klicken.
3. Oder "Logo auswählen" und ein PNG/JPG wählen.
4. "Zurücksetzen" vergibt wieder die nächste fortlaufende Nummer.
5. Mit Esc oder Klick daneben schließt sich das Fenster.

## Bekannte Grenzen
- Das Icon gilt pro Tab (nicht pro Webseite) und bleibt beim Neuladen des Tabs erhalten.
- Beim Wechsel auf ein anderes Favicon kann der Browser das alte Icon kurz zwischenspeichern.
- Beim Laden einer Seite zeigt der Browser im Tab erst den Ladekreis.

## Änderungen gegenüber der hochgeladenen Datei
- Fehler behoben: Eine ungültige Zeile (Python-Schreibweise) und eine doppelte Variable verhinderten, dass das Skript überhaupt lief.
- Fehler behoben: Beim ersten Start eines neuen Tabs gab es noch keinen Zustand, dadurch brach das Skript ab. Jetzt startet jeder neue Tab mit der fortlaufenden Nummer.
- Zurücksetzen über das Tampermonkey-Menü stürzt nicht mehr ab.
- Name ohne DEBUG, Version auf 1.9.1 gesetzt.

## Versionshistorie
- 1.9.1: Fehlerbehebungen (siehe oben), Paket mit Anleitung
- 1.9: Debug-Stand mit Vererbung, Fensterinfo und Standard-Startnummer

# CLAUDE.md

Projekt "Favicon pro Tab" mit zwei getrennten Versionen:

- `v1-userscript/` - Userscript (Tampermonkey), Dateien: `favicon-pro-tab.user.js`, README, `dokumentation.html`, `archiv/` (alte Stände). Versionen 1.x.
- `v2-extension/` - Chromium-Erweiterung (Manifest V3): `manifest.json`, `background.js`, `content.js`, `icons/`. Versionen 2.x.

Regeln:
- Änderungen immer nur in dem Ordner der jeweils gemeinten Version; Version 1 und 2 nicht vermischen.
- Bei jeder Änderung Version im Header/Manifest erhöhen und die README des Ordners (Versionshistorie) ergänzen.
- Fachliche Logik (Favicon setzen, Panel) ist in v1 und v2 weitgehend identisch; Fixes an einer Version prüfen, ob sie in die andere gehören.
- Vor dem Commit: `node --check` für alle JS-Dateien. Commits mit GitHub-Noreply-Autor; Repo: HiSchuminator/TabFavicon (Branch main).
- Lokale Arbeitskopie: `C:\PORTABLE\TabFavicon\` (gleiche Ordnerstruktur).
- Lokal liegen fertige ZIPs in `v2-extension\downloads\` (nicht im Repo). Beim ZIP-Bauen den Ordner `downloads` ausschließen. Releases: ZIP an das GitHub-Release hängen (Tag v2.x.x).

# Favicon pro Tab

Jedem Browser-Tab ein eigenes Favicon (Emoji oder Logo) und eine Farbleiste geben, damit viele offene Tabs schnell unterscheidbar sind.

Das Projekt gibt es in zwei unabhängigen Versionen. Beide lassen sich getrennt weiterentwickeln.

| Version | Ordner | Was es ist | Stand |
|---|---|---|---|
| **Version 1** | [`v1-userscript/`](v1-userscript/) | Userscript für Tampermonkey (oder Violentmonkey) | 1.7.2 |
| **Version 2** | [`v2-extension/`](v2-extension/) | Browser-Erweiterung (Manifest V3) für Chrome, Edge, Comet und andere Chromium-Browser | 2.0.0 |

**Download Version 2 (ZIP):** [Releases](https://github.com/HiSchuminator/TabFavicon/releases/latest)

## Welche Version?
- **Version 1** reicht, wenn Tampermonkey ohnehin installiert ist. Einfach per Kopieren und Einfügen.
- **Version 2** braucht keinen Skript-Manager, vererbt das Icon zuverlässig an neu geöffnete Tabs (über `openerTabId` statt Mittelklick-Erkennung) und räumt ihren Speicher selbst auf.

## Entwicklung
- Änderungen an Version 1 nur in `v1-userscript/`, an Version 2 nur in `v2-extension/`.
- Jede Version hat eine eigene README und eine INSTALLATION.txt (Schritt-für-Schritt) mit Installation, Funktionen und Versionshistorie.
- Versionsnummern: Version 1 zählt 1.x, Version 2 zählt 2.x.

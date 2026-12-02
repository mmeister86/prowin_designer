---
id: TASK-41
title: M5 inklusive Egress und Bildkosten abnehmen
status: In Progress
assignee: []
created_date: '2026-10-23T09:52:00Z'
updated_date: '2026-12-02T12:00:00Z'
labels:
  - prowin
  - implementation
milestone: m-5
dependencies:
  - TASK-40
  - TASK-22
  - TASK-84
documentation:
  - docs/prowin/doop-fork-umsetzung.md
  - docs/prowin/bezugsdokumente-referenz.md
priority: medium
ordinal: 41000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->

Die Bildpipeline erweitert die überprüften Datenflüsse um Magnific und muss gemeinsam mit dem Agent abgesichert sein.

Quellen: Umsetzung §§ 7.6, 11, 14 (M5)
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->

- [x] #1 Ein bestätigter Bildlauf erzeugt ein nutzbares Asset; ohne Bestätigung gibt es keinen kostenpflichtigen Request.
- [x] #2 Egress-Test umfasst die verifizierten Magnific-Hosts und blockiert frühere Bildprovider.
- [ ] #3 PII-Filter, Timeout, Rate Limit und Kostenkontrolle sind mit belegten Ergebnissen geprüft.

<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-01: Teil 1 umgesetzt. Egress-Fixture tests/fixtures/ai-egress.mjs erlaubt genau POST https://api.magnific.com/v1/ai/magnific-one und GET …/magnific-one/<uuid> mit redirect 'error'; tests/aiEgress.test.ts blockiert frühere Bildprovider und alle anderen Ziele. tests/m5Acceptance.test.ts fährt die echte Kette (MCP-Anfrage → Freigabe-Route → Job → generateImage → generateWithMagnific) mit Egress-Journal um einen simulierten Magnific-Transport; der Ergebnis-Download ist bewusst gestubbt (E-7). Matrix, Grenzen und Live-Runbook: docs/prowin/m5-abnahme.md.
AC1 NICHT abgehakt: „ohne Bestätigung kein Request“ ist simuliert belegt, aber ein bestätigter Lauf mit echtem Asset braucht einen bezahlten Live-Lauf nach Nutzerfreigabe (Runbook vorbereitet, nicht ausgeführt).
AC2 abgehakt (Testprozess-Egress; Ergebnis-Host nicht abgedeckt, nicht Produktionsfirewall).
AC3 NICHT abgehakt: PII-Filter, Timeout, Pro-Minute-Limit und zählbasierte Tages-/Personenlimits sind getestet (simuliert); creditbasierte Kostenkontrolle ist durch TASK-84 blockiert (Creditpreis für medium/1k unbekannt).
Blocker beim Nutzer: Freigabe und Ausführung des Live-Laufs; Versand der Anfrage für TASK-84.
2026-12-02: Bezahlter Live-Lauf (ein Lauf, vom Nutzer freigegeben, lokale Dev-Instanz) ausgeführt; Nachweis docs/prowin/evidence/magnific-live-2026-12-02.json, Matrix docs/prowin/m5-abnahme.md. Agent-Anfrage blieb pending (Platzhalter, kein Magnific-Aufruf), ein Klick auf Generieren (202), completed nach ca. 39 s, WebP 1024x1024 (1:1, 142.432 Byte), Frame aktualisierte sich ohne Neuladen. AC1 abgehakt.
AC3 bleibt offen: PII-Kontextfilter live bestätigt (Name/Telefon über Canvas-Kontext entfernt; Freitextname ohne Kontext bleibt, Restfragment „for, call.“ kosmetisch), zählbasierte Limits getestet; es fehlt nur der creditbasierte Kostenbeleg (Credit-Differenz, TASK-84 AC1). Nicht beobachtet: Ergebnis-Host (E-7).
Beim Lauf behoben: Vite-Dev-Proxy ohne /ir/ (f2448b86); veralteter KI-Hinweis im Onboarding.
<!-- SECTION:NOTES:END -->

---
id: TASK-40
title: Bildprompts filtern und Generierung nur nach Klick erlauben
status: Done
assignee: []
created_date: '2026-10-23T09:52:00Z'
updated_date: '2026-12-01T20:30:00Z'
labels:
  - prowin
  - implementation
milestone: m-5
dependencies:
  - TASK-39
  - TASK-29
documentation:
  - docs/prowin/doop-fork-umsetzung.md
  - docs/prowin/bezugsdokumente-referenz.md
priority: high
ordinal: 40000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->

Magnific ist der teuerste Schritt und darf weder automatisch durch den Agent starten noch persönliche Kontaktdaten aus dem Canvas erhalten.

Quellen: Umsetzung § 11; Referenz R4.5–R4.6
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->

- [x] #1 Jede Generierung benötigt eine ausdrückliche Nutzeraktion; Agent- und MCP-Aufrufe können die Bestätigung nicht umgehen.
- [x] #2 Der Adapter entfernt personenbezogene Inhalte einschließlich Namen, Telefonnummern und Adressen anhand Kontext/Rollen und Filter; Tests enthalten contact/date-Felder und Freitext.
- [x] #3 Der Prompt enthält no text, no letters, no logos, no watermarks; MCP_GENERATIONS_PER_MIN und konfigurierte Kostenlimits greifen.

<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-01: Umgesetzt im Branch feat/m5-magnific-bilder. `generate_image` (MCP und Resident) legt nur eine Bildanfrage an (`server/prowin/imageRequestTool.ts`, `imageRequests.ts`, Tabellen `image_requests` und `image_request_confirmations`, Migration 0043); Freigabe nur über die Browser-Session (`imageRequestRoutes.ts`, Panel `src/prowin/ImageRequestsPanel.tsx`). PII-Filter `imagePrompt.ts` (Rollen `contact`/`date`, Personen mit Zugriff, Regex für E-Mail/Telefon/IBAN/Adressen/Datum), erneut beim Senden; Suffix immer zuletzt; Limits zählbasiert (Tag, Person, Minute, offene Anfragen).
Belege: tests/agentImageRequests.test.ts, tests/imageRequests.test.ts, tests/imagePrompt.test.ts, tests/imageRequestsPanel.test.tsx, tests/m5Acceptance.test.ts. Matrix: docs/prowin/m5-abnahme.md.
Grenzen: Filter regelbasiert (Namen ohne Kontext und freie Adressen nicht erkannt, übervorsichtig bei Ziffernfolgen); Annahme einer Serverinstanz; Kostenlimits zählbasiert, creditbasiert blockiert durch TASK-84; manuelle Browserprüfung des Panels steht aus.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Bildgenerierung läuft nur nach ausdrücklicher Freigabe im Browser; Agent- und MCP-Aufrufe können keinen kostenpflichtigen Request auslösen. Prompts werden vor dem Speichern und vor dem Senden von personenbezogenen Daten bereinigt, tragen das Pflichtsuffix und unterliegen den Limits. Belegt durch automatisierte Tests mit simuliertem Magnific.
<!-- SECTION:FINAL_SUMMARY:END -->

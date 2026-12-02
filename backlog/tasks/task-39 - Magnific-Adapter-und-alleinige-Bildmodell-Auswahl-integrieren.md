---
id: TASK-39
title: Magnific-Adapter und alleinige Bildmodell-Auswahl integrieren
status: Done
assignee: []
created_date: '2026-10-23T09:52:00Z'
updated_date: '2026-12-01T20:30:00Z'
labels:
  - prowin
  - implementation
milestone: m-5
dependencies:
  - TASK-38
  - TASK-23
documentation:
  - docs/prowin/doop-fork-umsetzung.md
  - docs/prowin/bezugsdokumente-referenz.md
priority: medium
ordinal: 39000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->

Die bisherigen OpenAI/Gemini/Ark-Bildpfade werden durch Magnific ersetzt. Ergebnisse müssen als eigene Assets erhalten bleiben.

Quellen: Umsetzung § 11
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->

- [x] #1 magnific-one ist der vorgesehene Eintrag in IMAGE_MODELS; alte Bildprovider sind aus produktiven Pfaden und Konfiguration entfernt.
- [x] #2 Generierung verarbeitet Task-ID, Polling, Timeout und API-Fehler gemäß verifizierter API; Ergebnisse landen über storage als Assets.
- [x] #3 Tests decken Erfolg, Fehler, Timeout und Asset-Persistenz ab; Brand-Kit oder beschlossener Prompt-Fallback wird angewendet.

<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-01: Umgesetzt im Branch feat/m5-magnific-bilder (SDD-Plan docs/superpowers/plans/2026-12-01-m5-magnific-bilder.md, Spec mit E-1…E-12, Entscheidungsprotokoll backlog/decisions/decision-1). Client `server/prowin/magnific.ts` (ein POST, Polling 3 s, 30 s je Request, Deadline `MAGNIFIC_TIMEOUT_MS`, `redirect: 'error'`, Antworten ≤ 64 KiB, feste deutsche Fehlertexte), `server/imageGen.ts` nur noch Magnific, Registry `IMAGE_MODELS = [magnific-one]`, alte Env-Variablen entfernt, `MAGNIFIC_API_KEY` neu.
Belege: tests/magnificClient.test.ts, tests/imageGen.test.ts, tests/imagePrompt.test.ts (Bildsprache-Fallback aus DESIGN-prowin.md § 7; Brand-Kit Q5 bleibt offen), tests/m5Acceptance.test.ts. Alle Belege mit simuliertem Transport; kein echter Magnific-Aufruf. Matrix: docs/prowin/m5-abnahme.md.
Grenzen: Ergebnis-Host unbeobachtet (E-7); `3:2`/`2:3` nur aus dem OpenAPI-Enum, nur `1:1` live belegt.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Magnific One ist das einzige Bildmodell; der Adapter verarbeitet Task-ID, Polling, Timeout und Fehler gemäß der verifizierten API, die Ergebnisse landen als WebP-Assets. Nachweis durch Offline-Tests, kein neuer Live-Lauf.
<!-- SECTION:FINAL_SUMMARY:END -->

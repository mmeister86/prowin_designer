---
id: TASK-84
title: Magnific-Kosten, Nutzungsrechte und DPA-Nachweise einholen
status: In Progress
assignee: []
created_date: '2026-11-27T21:30:30Z'
updated_date: '2026-12-02T12:00:00Z'
labels:
  - prowin
  - decision
  - ai
milestone: m-5
dependencies: []
references:
  - docs/prowin/magnific-pruefung.md
priority: high
ordinal: 100000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Ausgelagert aus TASK-38 AC3. Die API-Verifikation (TASK-38) hat Kosten, Rechte und Datenschutz nur so weit dokumentiert, wie öffentliche Quellen reichen; die Lücken stehen in docs/prowin/magnific-pruefung.md §§ 5, 6 und 10. Diese Nachweise müssen vor der M5-Abnahme vorliegen und dürfen nicht geschätzt werden.

Quellen: Umsetzung §§ 7.6, 11, 17 (Q5); Referenz R4.4, R4.6; docs/prowin/magnific-pruefung.md
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Credit-Preis für die vorgesehene Konfiguration (z. B. quality medium / 1k) ist aus Account oder Anbieterauskunft belegt, inklusive einer nachgewiesenen Abbuchung oder schriftlichen Preisangabe.
- [ ] #2 Output-Rechte für reine API-Kunden und die Attributionspflicht (API Terms §7.1, Powered by Magnific) sind für doop schriftlich geklärt.
- [ ] #3 DPA, Subprozessorliste, Verarbeitungsregionen und Retention-Fristen liegen vor (z. B. Anfrage an rpd@magnific.com) und sind in docs/prowin/magnific-pruefung.md nachgetragen.
- [x] #4 Stockfoto-Nutzung bleibt eine separate offene Entscheidung und wird hier nicht entschieden.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-01: Vorbereitet, nicht erledigt. Anfragetext (deutsch und englisch) für rpd@magnific.com in docs/prowin/magnific-anfrage-entwurf.md; er wurde nicht versendet. Versand und Antworten brauchen den Nutzer (E-12). AC1–AC3 bleiben offen, bis schriftliche Antworten oder eine nachgewiesene Abbuchung vorliegen; der bezahlte Live-Lauf von TASK-41 (Credit-Stand vorher/nachher) liefert einen Teilnachweis für AC1. Die M5-Umsetzung nimmt bis dahin die Attribution „Bilder erzeugt mit Magnific“ (E-10) vorsorglich auf und begrenzt Kosten nur zählbasiert.
AC4 bleibt eine Aussage ohne Entscheidung: Stockfoto-Nutzung wurde hier nicht entschieden und bleibt separat offen.
2026-12-02: Ein bestätigter Live-Lauf über die integrierte Pipeline fand statt (docs/prowin/evidence/magnific-live-2026-12-02.json; ein Bild, quality medium / 1k, 1:1). Der Credit-Stand wurde dabei nicht erfasst: Für AC1 muss der Nutzer die Credit-Differenz im Magnific-Dashboard ablesen (Nutzung dieses einen Laufs) und hier eintragen. Außerdem wurde am 02.12.2026 ein Gmail-Entwurf an rpd@magnific.com im Postfach des Nutzers vorbereitet; er wurde nicht versendet. AC1–AC3 bleiben offen.
<!-- SECTION:NOTES:END -->

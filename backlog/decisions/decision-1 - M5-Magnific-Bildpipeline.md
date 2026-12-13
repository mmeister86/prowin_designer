---
id: decision-1
title: M5-Magnific-Bildpipeline
date: '2026-12-01'
status: accepted
---

## Context

Magnific One ersetzt die bisherigen OpenAI-/Gemini-/Ark-Bildpfade (TASK-39). Bildgenerierung ist der
teuerste Schritt und darf nicht automatisch durch den Agenten starten (TASK-40); personenbezogene
Kontaktdaten dürfen nicht im Bildprompt landen. Creditpreis, Rechte, DPA und Regionen sind ungeklärt
(TASK-84), die API-Fakten stehen in `docs/prowin/magnific-pruefung.md`.

Die folgenden Entscheidungen hat der Controller **im Auftrag des Nutzers getroffen** (Auftrag vom
01.12.2026: „Entscheidungen in meinem Namen treffen und dokumentieren“). Sie sind nicht vom Nutzer
einzeln bestätigt und können von ihm geändert werden. Volltext: `docs/superpowers/specs/2026-12-01-m5-magnific-bilder-design.md`.

## Decision

- **E-1 Feste Qualitätsstufe:** `mode: quality`, `quality: medium`, `resolution: 1k`, ein Bild pro Lauf; `aspect_ratio` aus dem OpenAPI-Enum (`1:1`, `3:2`, `2:3`); das Tool-Argument `quality` wird ignoriert.
- **E-2 Bildanfrage:** `generate_image` legt nur eine Anfrage `pending` an und gibt eine stabile URL `/ir/<id>` zurück; Platzhalter bis zur Freigabe, danach das Asset.
- **E-3 Freigabe:** jede angemeldete Person mit dauerhaftem Zugriff (Eigentümer, Mitglieder, Workspace-Mitglieder; nicht Besucher mit reinem Link-Edit-Zugriff; Verwerfen genügt Schreibzugriff), nur über die Browser-Session (Cookie, Origin-Prüfung); kein Bearer-/MCP-/Agent-Weg, kein Freigabe-Tool.
- **E-4 Kostenkontrolle ohne Creditpreis:** zählbasiert, `IMAGE_GENERATIONS_PER_DAY` (50) und `IMAGE_GENERATIONS_PER_USER_PER_DAY` (10), rollierend 24 h ab Freigabe; `MCP_GENERATIONS_PER_MIN` für Anlegen und Freigeben; höchstens 20 offene Anfragen je Arbeitsfläche; `0` sperrt.
- **E-5 Keine Doppelabrechnung:** ein POST je Freigabe, nie wiederholt; beim Start laufende Anfragen werden `failed` und nicht neu gesendet; erneute Freigabe ist eine neue, gezählte Freigabe.
- **E-6 Polling:** 3 s, Gesamtdeadline `MAGNIFIC_TIMEOUT_MS` (180000), 30 s je Request, `redirect: 'error'`, Antworten ≤ 64 KiB; Download nur `https:` über `fetchRemote`.
- **E-7 Ergebnis-Host:** unbeobachtet; Download außerhalb der KI-Egress-Allowlist, als offene Lücke dokumentiert.
- **E-8 PII-Filter im Adapter:** entfernt E-Mail, Telefon, IBAN, Straßen-/PLZ-Muster, Datumsangaben, `contact`-/`date`-Texte und Namen der Personen mit Zugriff; kein Motiv übrig → Ablehnung.
- **E-9 Prompt-Aufbau:** Motiv, Bildsprache-Zeile aus `DESIGN-prowin.md` § 7, Suffix `no text, no letters, no logos, no watermarks` immer zuletzt, ≤ 2000 Zeichen.
- **E-10 Attribution vorsorglich:** „Bilder erzeugt mit Magnific“ im Panel, bis TASK-84 die Pflicht klärt.
- **E-11 Registry:** `IMAGE_MODELS = [magnific-one]`; `GEMINI_MODELS_URL`, `ARK_IMAGES_URL`, `DOOP_IMAGE_ROUTER_MODEL` entfallen; `MAGNIFIC_API_KEY` neu; alte Präferenzen = keine Präferenz.
- **E-12 Kein bezahlter Live-Lauf und keine externe Mail ohne den Nutzer:** TASK-41 AC1 und TASK-84 bleiben offen, vorbereitet.

Zusätzliche Entscheidungen während der Umsetzung (Controller, gleicher Auftrag):

- Ein Netzwerkfehler beim POST gilt konservativ als gesendet (`submitted: true`), weil die Anfrage den Anbieter erreicht haben kann; Meldung „Möglicherweise wurden trotzdem Kosten verursacht“.
- Der PII-Filter bricht bei zu vielen Kontextbegriffen mit einem Fehler ab (fail closed) statt Begriffe zu überspringen; Namen haben Vorrang. Übervorsichtiges Entfernen (großgeschriebene Kontextwörter, Ziffernfolgen ab 7 Ziffern) ist akzeptiert.
- Erneute Bestätigungen werden in einer append-only Tabelle `image_request_confirmations` (Migration 0043) gezählt, nicht über die Anfragezeile.
- Dev-Origin (Vite-Port/LAN-Host) wird nur außerhalb von Produktion als gleiche Origin akzeptiert, wenn Origin und Host übereinstimmen.
- Die Abnahme (TASK-41) nutzt einen simulierten Transport und stubbt den Ergebnis-Download; sie behauptet keine Live-Verifikation.

Änderung vom 03.12.2026 (**vom Nutzer entschieden**: „der Agent darf nach Beauftragung direkt Bilder generieren“):

- **E-13 Auftrag als Freigabe:** Fordert der eingebaute Agent (Resident) per `generate_image` ein Bild an, gibt der Server die Anfrage sofort im Namen der Person frei, die den Auftrag erteilt hat (`confirmImageRequestForRequester`). Es gelten dieselben Bedingungen wie beim Klick: dauerhafter Zugriff (E-3), Tages- und Minutenlimits (E-4), eine gezählte Freigabe in `image_request_confirmations`, PII-Filter (E-8). Ohne dauerhaften Zugriff oder bei erreichtem Limit bleibt die Anfrage `pending` und kann im Panel freigegeben werden. Höchstens 4 Bilder je Auftrag. Externe MCP-Agenten erhalten weiterhin keinen Freigabeweg (E-3 gilt für sie unverändert); der Local Agent hat kein `generate_image`. Ersetzt für den Resident die Vorgabe „nur auf ausdrücklichen Klick“ (R4.5, Umsetzung § 11). `screenshot_frame` wartet bis zu 120 s auf laufende Bilder des Frames.

## Consequences

- Seit E-13 löst ein Auftrag an den eingebauten Agenten bis zu 4 Bildgenerierungen ohne weiteren Klick aus; externe Agenten können keine Kosten auslösen. Kosten sind nur über zählbasierte Limits begrenzt, bis der Creditpreis vorliegt (TASK-84). Ein creditbasiertes Limit bleibt Folgearbeit.
- Annahme einer Serverinstanz (Mutex, Pro-Minute-Zähler, Wiederherstellung beim Start); bei mehreren Instanzen sind diese Teile nicht korrekt.
- Der Bildprompt geht an Magnific (Region/DPA offen) und wird von keiner Requesty-Prüfung erfasst; das Egress-Journal deckt nur den Testprozess und nicht den Ergebnis-Download ab.
- Der Nutzer muss einen bezahlten Live-Lauf freigeben und die Anfrage an Magnific senden; siehe `docs/prowin/m5-abnahme.md` und `docs/prowin/magnific-anfrage-entwurf.md`.
- Brand-Kit-Anbindung (Q5), Stockfotos, Webhooks, Referenzbilder und Draft-Modus bleiben außerhalb des Umfangs.

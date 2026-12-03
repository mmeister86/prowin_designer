# M5-Abnahmematrix (TASK-39, TASK-40, TASK-41)

Stand: 02.12.2026. **TASK-39 und TASK-40 sind umgesetzt und mit automatisierten Tests belegt (Done).
TASK-41 bleibt In Progress:** AC1 ist durch den Live-Lauf vom 02.12.2026 belegt; die
Kostenkontrolle ist nur zählbasiert belegt (Creditpreis offen, TASK-84). **Keine Milestone-Freigabe.**
Grundlage: [Umsetzung §§ 7.6, 11, 14](doop-fork-umsetzung.md), [Magnific-Prüfung](magnific-pruefung.md),
[Entscheidungsprotokoll](../../backlog/decisions/decision-1%20-%20M5-Magnific-Bildpipeline.md) (E-1…E-12).

## Evidenzklassen

| Klasse               | Bedeutung in diesem Dokument                                                                                                                                                                  |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Test (simuliert)** | Automatisierter Test mit simuliertem Magnific-Transport. Beweist Logik und Grenzen im Code, nicht den Anbieter.                                                                               |
| **Live-Beobachtung** | Läufe vom 09.11.2026 ([Nachweis](evidence/magnific-live-2026-11-09.json), vor der Integration) und vom 02.12.2026 ([Nachweis](evidence/magnific-live-2026-12-02.json), integrierte Pipeline). |
| **Offen**            | Kein Beleg; braucht den Nutzer oder den Anbieter.                                                                                                                                             |

Durch einen echten Magnific-Aufruf nach der Integration belegt ist nur der eine Lauf vom 02.12.2026; alles andere ist simuliert.

## Architektur in einem Absatz

`generate_image` (MCP und Resident) legt nur eine **Bildanfrage** (`pending`) an und liefert eine
stabile `/ir/<id>`-URL. Eine angemeldete Person gibt sie im Browser frei (Cookie-Session, kein
Bearer-Token, Origin-Prüfung). Der Server filtert den Prompt erneut, sendet genau einen POST,
pollt alle 3 s, lädt das Ergebnis, speichert es über `sharp` und `createAsset` als WebP-Asset und
setzt die Anfrage auf `completed`. Details: [M5-Spec](../superpowers/specs/2026-12-01-m5-magnific-bilder-design.md).

## TASK-39 – Adapter und alleiniges Bildmodell

| AC  | Wortlaut (gekürzt)                                                                                         | Belege                                                                                                                                                                                                                                                                                                                               | Status           |
| --- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| 1   | `magnific-one` ist der Eintrag in `IMAGE_MODELS`; alte Bildprovider aus Pfaden und Konfiguration entfernt. | `tests/imageGen.test.ts`: „holds Magnific One as the only entry“, „reads a retired stored preference as no preference“, „reports availability from the server key“. Env-Variablen `GEMINI_MODELS_URL`, `ARK_IMAGES_URL`, `DOOP_IMAGE_ROUTER_MODEL` entfernt; `OPENAI/GEMINI/ARK_API_KEY` nur noch als verbotene Namen im Boot-Guard. | Test (simuliert) |
| 2   | Task-ID, Polling, Timeout, API-Fehler gemäß API; Ergebnisse als Assets über `storage`.                     | `tests/magnificClient.test.ts` (POST einmal, Polling nur der erzeugten Task, Fehlerabbildung, Deadline, Body-Limit, UUID-/Status-Prüfung); `tests/imageGen.test.ts` „stores the generated webp through createAsset and storage“; `tests/m5Acceptance.test.ts` durchläuft die Kette bis zum Asset und zu `/ir/`.                      | Test (simuliert) |
| 3   | Tests für Erfolg, Fehler, Timeout, Asset-Persistenz; Brand-Kit oder Prompt-Fallback wird angewendet.       | Erfolg/Fehler/Timeout: `tests/magnificClient.test.ts`, `tests/imageGen.test.ts` („times out when the task never completes“). Fallback: `tests/imagePrompt.test.ts` „ends with the exact suffix and carries the brand line“ (Bildsprache-Zeile aus `DESIGN-prowin.md` § 7; Brand-Kit-Anbindung Q5 bleibt offen).                      | Test (simuliert) |

## TASK-40 – Filter und Freigabe nur per Klick

> **Geändert am 03.12.2026 (E-13):** Für den eingebauten Agenten gilt der Auftrag als Freigabe (gleiche Zugriffs- und Limitprüfung, gezählte Freigabe). Zeile 1 gilt seitdem für externe MCP-Agenten; Nachweise für E-13: `tests/agentImageRequests.test.ts` („generates right away…“, „leaves the request for a human…“, „…daily limit…“) und `tests/imageRequests.test.ts` (`confirmImageRequestForRequester`, `waitForImageRequestsIn`).

| AC  | Wortlaut (gekürzt)                                                                                         | Belege                                                                                                                                                                                                                                                                                                                                                                                                               | Status                               |
| --- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| 1   | Jede Generierung braucht eine ausdrückliche Nutzeraktion; Agent/MCP können nicht umgehen.                  | `tests/agentImageRequests.test.ts`: MCP und Resident legen nur `pending` an, kein Fetch; „registers no tool that confirms or approves an image“. `tests/imageRequests.test.ts` (HTTP): 403 bei Bearer, ohne Cookie, ohne/fremdem Origin. `tests/m5Acceptance.test.ts`: Anfrage → kein Request; Freigabe per Bearer/ohne Session → 403, kein Request. `tests/imageRequestsPanel.test.tsx`: UI gibt genau einmal frei. | Test (simuliert)                     |
| 2   | Adapter entfernt Namen, Telefon, Adressen anhand Kontext/Rollen und Filter; Tests mit contact/date.        | `tests/imagePrompt.test.ts` (Rollen-Extraktion, E-Mail/Telefon/IBAN/Datum/Straße/PLZ, Kontexttexte, Namen, fail-closed bei zu vielen Begriffen); `tests/imageRequests.test.ts` („filters again at send time“); `tests/m5Acceptance.test.ts` prüft den **gesendeten POST-Body** auf contact/date/Personendaten.                                                                                                       | Test (simuliert)                     |
| 3   | Suffix `no text, no letters, no logos, no watermarks`; `MCP_GENERATIONS_PER_MIN` und Kostenlimits greifen. | `tests/imagePrompt.test.ts` (Suffix zuletzt, nie gekürzt, idempotent); `tests/imageRequests.test.ts` („enforces MCP_GENERATIONS_PER_MIN per person“, Tages- und Personenlimit, `0` sperrt, „allows at most 20 open requests per canvas“); `tests/m5Acceptance.test.ts` („daily limit“ → kein Request).                                                                                                               | Test (simuliert); Kosten zählbasiert |

## TASK-41 – M5-Abnahme inklusive Egress und Bildkosten

| AC  | Wortlaut                                                                                               | Belege                                                                                                                                                                                                                                                                                                                                                                                                                          | Status                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Ein bestätigter Bildlauf erzeugt ein nutzbares Asset; ohne Bestätigung kein kostenpflichtiger Request. | „Ohne Bestätigung kein Request“: `tests/m5Acceptance.test.ts` (Journal fehlt bis zur Freigabe, Transport nie aufgerufen). „Bestätigter Lauf erzeugt ein Asset“: **nur simuliert** (gleicher Test: ein POST, ein GET, WebP-Asset, `/ir/` leitet auf `/a/<id>.webp`).                                                                                                                                                             | **Belegt** durch den bezahlten Live-Lauf vom 02.12.2026 ([Nachweis](evidence/magnific-live-2026-12-02.json)): Freigabe per Klick, `completed` nach ca. 39 s, WebP 1024×1024 (1:1), im Frame sichtbar, `/ir/` leitet auf `/a/<id>.webp`. Ergebnis-Host und Credit-Differenz nicht beobachtet.                                                                                                                                                                                                                  |
| 2   | Egress-Test umfasst die verifizierten Magnific-Hosts und blockiert frühere Bildprovider.               | `tests/aiEgress.test.ts`: erlaubt nur `POST …/v1/ai/magnific-one` und `GET …/magnific-one/<uuid>` mit `redirect: 'error'`; blockiert andere Pfade, Query, Fragment, Userinfo, Port, `http:`, falsche Methoden, `api.openai.com`, `generativelanguage.googleapis.com`, `ark.ap-southeast.bytepluses.com`, `api.freepik.com`. `tests/m5Acceptance.test.ts`: Journal der echten Kette (zwei erlaubte Einträge, keine blockierten). | Test (simuliert), Prozessgrenze des Tests; Ergebnis-Host nicht abgedeckt (E-7), siehe Grenzen.                                                                                                                                                                                                                                                                                                                                                                                                                |
| 3   | PII-Filter, Timeout, Rate Limit und Kostenkontrolle mit belegten Ergebnissen geprüft.                  | PII: `tests/m5Acceptance.test.ts` (POST-Body ohne Kontakt-, Datums- und Personendaten). Timeout: gleicher Test, `failed`, genau ein POST, kein zweiter. Rate Limit: `tests/imageRequests.test.ts` (pro Minute). Kosten: Tageslimits instanzweit und pro Person, `0` sperrt, kein Request bei Limit.                                                                                                                             | Teilweise belegt: **zählbasierte** Limits getestet; **creditbasierte** Kostenkontrolle ist durch TASK-84 blockiert (Creditpreis für `medium`/`1k` ungeklärt). Der Haken bleibt daher offen, bis die Credit-Differenz (TASK-84 AC1) vorliegt. Live beobachtet am 02.12.2026: Der Kontextfilter entfernte Name und Telefonnummer aus dem gesendeten Prompt (Kontaktfeld im Frame); ein Freitextname ohne Kontext blieb erhalten (bestätigt die dokumentierte Grenze); Restfragment „for, call.“ ist kosmetisch. |

## Bezahlter Live-Lauf (Runbook, TASK-41 AC1)

**Ausgeführt am 02.12.2026** (ein Lauf, nach ausdrücklicher Freigabe des Nutzers; lokale Dev-Instanz; [Nachweis](evidence/magnific-live-2026-12-02.json)). Ergebnis: Schritte 1, 3, 4, 5 und 8 erledigt (`completed` nach ca. 39 s, WebP 1024×1024, 142.432 Byte, 1:1, ohne Text/Logos/Personen, Frame ohne Neuladen aktualisiert). **Offen geblieben:** Schritt 2/6 (Credit-Differenz, vom Nutzer im Dashboard zu lesen, TASK-84 AC1), Ergebnis-Host (E-7) und Originalgröße vor WebP (Schritt 7, teilweise). Vorgesehener Ablauf:

1. **Vorbedingungen:** `MAGNIFIC_API_KEY` auf der Testinstanz gesetzt (privat bereitgestellt, nie committet); im Magnific-Dashboard ein Credit-Limit gesetzt und dessen Betrag notiert; `IMAGE_GENERATIONS_PER_DAY` und `IMAGE_GENERATIONS_PER_USER_PER_DAY` auf kleine Werte; Boot-Guard-Variablen ungesetzt.
2. **Kontostand vorher:** Credit-Stand im Magnific-Dashboard mit Zeitstempel festhalten.
3. **Anfrage:** In einer Testarbeitsfläche den Agenten ein Bild anfordern lassen (Motiv ohne Personenbezug). Prüfen: In der Bildanfragen-Liste steht eine Anfrage `pending`, `/ir/<id>` zeigt den Platzhalter, im Magnific-Dashboard erscheint noch keine Nutzung.
4. **Freigabe:** Einmal „Generieren“ im Browser klicken. Nicht erneut klicken, nicht wiederholen, auch nicht bei `failed` (jede Freigabe zählt und kann kosten).
5. **Prüfen:** Status `completed`; Asset im Frame sichtbar (Seite neu laden, `/ir/<id>` leitet auf `/a/<id>.webp`); Seitenverhältnis `1:1`; Bild ohne Text und Logos.
6. **Kontostand nachher:** Credit-Stand erneut festhalten; die Differenz ist der erste Nachweis für TASK-84 AC1. Die Ergebnis-URL wird bewusst nicht geloggt; den Ergebnis-Host daher, sofern möglich, im Netzwerkprotokoll der Testinstanz festhalten (schließt Lücke E-7).
7. **Ergebnisdatei:** Dateigröße und Pixelmaße des Ergebnisses (vor der WebP-Umwandlung, soweit erfassbar, und des gespeicherten Assets) festhalten; der Download erlaubt bis 25 MB.
8. **Dokumentieren:** Datum, Differenz, Dauer, Ergebnis; bereinigt (ohne Key, ohne Ergebnis-URL-Pfad) unter `docs/prowin/evidence/` ablegen und TASK-41 AC1 erst dann abhaken.

## Grenzen und bekannte Einschränkungen

- **Alles simuliert:** Der Abnahmetest nutzt einen simulierten Magnific-Transport und eine In-Memory-Byte-Ablage. Er belegt weder reale Antwortzeiten, Fehlerverhalten, Kosten noch den echten Ergebnis-Host.
- **Ergebnis-Download außerhalb (E-7):** Der Host der Ergebnis-URL ist nie beobachtet worden. Der Download (`fetchRemote`, SSRF-Schutz) liegt außerhalb der KI-Egress-Allowlist und ist im Abnahmetest **gestubbt**. Die Kette zeigt nur, dass die URL übergeben wird.
- **Egress nur Testprozess:** wie in [Egress-Prüfung](egress-pruefung.md): keine Produktionsfirewall, keine Messung von Node-HTTP/Undici/Chromium-Verkehr.
- **Region/DPA:** Verarbeitung bei Magnific (Region, Subprozessoren, Retention) ist ungeklärt (TASK-84). Der Bildprompt geht an Magnific, nicht an Requesty. Bildinhalte werden nicht geprüft.
- **Filter ist regelbasiert:** nicht erkannt werden Namen Dritter ohne Kontext, freie Adressen ohne Straßenmuster. Bewusst übervorsichtig bei Ziffernfolgen ab 7 Ziffern und großgeschriebenen Kontextwörtern; zu viele Kontextbegriffe lösen eine Ablehnung aus (fail closed).
- **Eine Instanz vorausgesetzt:** Mutex, Pro-Minute-Zähler (im Speicher) und die Wiederherstellung beim Start (`running` → `failed`) gehen von genau einem Serverprozess aus. Bei Rolling Deploys oder mehreren Instanzen kann ein laufender Auftrag des alten Prozesses fälschlich als unterbrochen markiert werden und Limits werden nicht gemeinsam gezählt (Tageslimits liegen in der Datenbank, die Pro-Minute-Prüfung nicht).
- **Freigabe atomar:** Freigabe-Eintrag und Statuswechsel auf `running` liegen in einer Transaktion; schlägt sie fehl, bleibt der Status unverändert (503). Ohne `MAGNIFIC_API_KEY` wird die Freigabe vorab mit 409 abgewiesen (keine Zählung, kein Eintrag). Die Tabelle `image_request_confirmations` wird nicht bereinigt.
- **Freigabe nur mit dauerhaftem Zugriff:** Eigentümer, Mitglieder und Workspace-Mitglieder dürfen kostenpflichtig freigeben, Besucher mit reinem Link-Edit-Zugriff nicht (403); Verwerfen genügt Schreibzugriff.
- **Ergebnisgröße:** Der Ergebnis-Download ist auf 25 MB begrenzt (statt 5 MB); das Bild wird vor `createAsset` zu WebP umkodiert, dessen 5-MB-Grenze danach gilt.
- **Gesamtzeit:** Die Gesamtdauer kann `MAGNIFIC_TIMEOUT_MS` um das Timeout des Ergebnis-Downloads überschreiten.
- **Kostenhinweis:** Eine fehlgeschlagene Anfrage nach gesendetem POST trägt den Hinweis, dass Kosten entstanden sein können; ein Timeout bricht nur die Wartezeit ab, nicht eine laufende Erzeugung beim Anbieter.
- **Attribution (E-10):** „Bilder erzeugt mit Magnific“ steht nur im Panel-Fuß, nicht am Freigabeknopf, bis TASK-84 die Pflicht klärt.
- **Kein Re-Sync nach WebSocket-Reconnect:** Das Panel kann nach einem Verbindungsabbruch veraltete Zustände zeigen, bis es neu geladen wird.
- **Seitenverhältnisse:** `3:2` und `2:3` stammen aus dem OpenAPI-Enum, nur `1:1` ist live belegt.
- **Alte Bildmodell-Präferenzen** gespeicherter Nutzer lesen sich als „keine Präferenz“.
- **Bekannte Kleinigkeiten ohne Funktionswirkung:** zwei nicht dekodierte numerische HTML-Entities in der Rollen-Extraktion, ein nicht geschlossenes Rollen-Tag verschluckt den Rest, Straßenmuster-Fehltreffer („Parkplatz 2“), 1–2-stellige Namensteile werden nicht entfernt, Restfragment im bereinigten Prompt nach entfernten Kontaktdaten (live beobachtet: „for, call.“, kosmetisch).

## Offene Punkte für den Nutzer

| Punkt                                                                 | Wer     | Verweis                                                 |
| --------------------------------------------------------------------- | ------- | ------------------------------------------------------- |
| Credit-Differenz des Live-Laufs vom 02.12.2026 im Dashboard ablesen   | Nutzer  | TASK-84 AC1                                             |
| Anfrage an Magnific senden (Preis, Rechte/Attribution, DPA, Regionen) | Nutzer  | [Entwurf](magnific-anfrage-entwurf.md); TASK-84 AC1–AC3 |
| Ergebnis-Host beobachten und ggf. in die Egress-Prüfung aufnehmen     | offen   | E-7 (im Lauf vom 02.12.2026 nicht protokolliert)        |
| Brand-Kit-Anbindung (Q5)                                              | später  | Fallback `DESIGN-prowin.md` § 7                         |
| Stockfoto-Entscheidung                                                | separat | TASK-84 AC4                                             |
| Manuelle UI-Prüfung des Bildanfragen-Panels im Browser                | Nutzer  | nur durch Komponenten-Tests belegt, kein Browser-Smoke  |

## Reproduzieren

```bash
bun run test -- tests/aiEgress.test.ts tests/m5Acceptance.test.ts
bun run test -- tests/magnificClient.test.ts tests/imageGen.test.ts tests/imagePrompt.test.ts tests/imageRequests.test.ts tests/agentImageRequests.test.ts tests/imageRequestsPanel.test.tsx
bun run typecheck && bun run lint && bun run format:check && bun run doc-lint
```

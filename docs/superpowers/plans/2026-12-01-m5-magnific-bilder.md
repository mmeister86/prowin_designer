# M5 Magnific-Bilder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Magnific One als einziges Bildmodell mit PII-Filter, ausdrücklicher Freigabe per Klick und
Kostenkontrolle (Milestone M5: TASK-39, TASK-40, TASK-41; TASK-84 vorbereitet).

**Spec:** `docs/superpowers/specs/2026-12-01-m5-magnific-bilder-design.md` (bindend; Entscheidungen E-1…E-12).

**Tech Stack:** TypeScript strict, Express, drizzle (Postgres/pglite), ws-Raum, React 18, Vitest. Keine neuen Dependencies.

## Global Constraints

- Verifizierte API exakt laut `docs/prowin/magnific-pruefung.md` § 3: Basis `https://api.magnific.com`,
  Header `x-magnific-api-key`, `POST /v1/ai/magnific-one`, `GET /v1/ai/magnific-one/{task-id}`,
  Status `CREATED | IN_PROGRESS | COMPLETED | FAILED`, Prompt 1–2000 Zeichen.
- Feste Konfiguration `{ mode: 'quality', quality: 'medium', resolution: '1k' }`; `aspect_ratio` nur mit belegten Werten (`1:1` live belegt).
- Ein POST pro Freigabe, nie wiederholt; `redirect: 'error'`; 30 s pro Request inkl. Body; Antworten ≤ 64 KiB; Poll-Intervall 3 s; Gesamtdeadline `MAGNIFIC_TIMEOUT_MS` (Default 180000).
- Kein Agent-/MCP-/Bearer-Pfad darf einen Magnific-Request auslösen; nur die Browser-Session-Freigabe.
- Prompt-Suffix wörtlich `no text, no letters, no logos, no watermarks`, immer am Ende, nie gekürzt.
- Keine Provider-Rohtexte, Keys oder Ergebnis-URLs in Fehlermeldungen, Logs an Clients oder Analytics.
- Neue proWIN-Logik in `server/prowin/`, `shared/prowin/`, `src/prowin/`; im Core nur dünne Einhängepunkte.
- Nutzersichtbare Texte auf Deutsch (Du-Form wie im Rest der App); UI nur aus `src/components/ui`-Primitiven (ESLint-Regeln in `.context/CODESTYLE.md`).
- Kein echter Magnific-Aufruf in Tests oder während der Umsetzung (nur injizierter/gestubbter Transport). Keine Secrets lesen oder versionieren.
- Prettier-Stil: keine Semikolons, Single Quotes, Breite 120. `process.env` nur in `server/env.ts`.
- Vor jedem Commit: `bun run typecheck`, `bun run lint`, betroffene Tests (`bun run test -- tests/<datei>.test.ts`). Conventional Commits.

---

### Task 1: Magnific-Client im Server

**Files:**

- Create: `server/prowin/magnific.ts`
- Create: `tests/magnificClient.test.ts`
- Modify: `server/env.ts` (neu: `MAGNIFIC_API_KEY` optional, `MAGNIFIC_TIMEOUT_MS` positiver Int Default 180000)
- Modify: `.env.example` (beide Variablen dokumentieren, Key leer)

**Requirements:**

- `generateWithMagnific(prompt: string, aspect: ImageAspect, deps?)` → `Promise<Buffer>` (Bildbytes des Ergebnisses).
  `deps` injiziert `fetch`, `now` (monoton), `sleep`, `download(url)` (Default: `fetchRemote` aus `server/assets.ts`), `apiKey`, `timeoutMs`.
- Request-Body exakt `{ prompt, mode: 'quality', quality: 'medium', resolution: '1k', aspect_ratio }`.
  `aspect_ratio`-Abbildung für `square | landscape | portrait`: Lies das offizielle OpenAPI
  (`https://storage.googleapis.com/fc-freepik-pro-rev1-eu-api-specs/magnific-api-v1-openapi.yaml?v=51`, Abschnitt Magnific One)
  und verwende nur dort belegte Enum-Werte; dokumentiere die gelesenen Werte als Kommentar mit Abrufdatum. Ist kein passender
  Wert belegt oder ist die Quelle nicht abrufbar, nutze `1:1` für alle und vermerke das im Report.
- Task-ID muss UUID sein und darf den Key nicht enthalten; GETs nur auf genau diese ID. Unbekannter Status, `FAILED`,
  `COMPLETED` ohne Ergebnis, Nicht-HTTPS-Ergebnis-URL, ungültiges JSON, HTTP-Fehler, Netzwerkfehler, Redirect und Deadline
  enden mit einer `MagnificError` (eigene Klasse mit `code`: `auth | rejected | unavailable | failed | timeout | invalid-response | not-configured`)
  und einem festen deutschen Text ohne Rohbody. 401 → `auth`; 400 → `rejected`; 5xx/503/Netzwerk → `unavailable`.
- Kein Key konfiguriert → `not-configured`, ohne Netzwerk.
- Nur der POST zählt als „gesendet“: `MagnificError` trägt `submitted: boolean`, damit der Aufrufer weiß, ob Kosten entstehen konnten.
- Tests: Erfolg (CREATED→IN_PROGRESS→COMPLETED, genau ein POST, exakter Body/Header/`redirect: 'error'`), FAILED, 400/401/500/503,
  Netzwerkfehler, Deadline mit Fake-Uhr, hängender Body (30 s), zu große Antwort, fremde/ungültige Task-ID, Nicht-HTTPS-Ergebnis,
  kein Key → kein Fetch; in keinem Fehlertext erscheinen Key oder Ergebnis-URL.

**Verification:** `bun run test -- tests/magnificClient.test.ts`, `bun run typecheck`, `bun run lint`.
Commit: `feat(prowin): add magnific one client`.

---

### Task 2: Magnific als alleiniges Bildmodell (TASK-39)

**Files:**

- Modify: `shared/modelMenu.ts` (`ImageProvider = 'magnific'`, ein Eintrag `{ id: 'magnific-one', name: 'Magnific One', blurb: <deutsch, ohne Werbeversprechen>, provider: 'magnific' }`)
- Modify: `server/imageGen.ts` (OpenAI-/Gemini-/Ark-Generatoren und Hilfskonstanten entfernen; Provider-Zweig `magnific` über `generateWithMagnific`; `serverImageGenEnabled()` = Key gesetzt; `finish()`/WebP/Preview bleibt; Auth-Fehler → „Der Bilddienst hat den Server-Schlüssel MAGNIFIC_API_KEY abgelehnt.“)
- Modify: `server/env.ts` (`DOOP_IMAGE_MODEL` Default `magnific-one`; `ARK_IMAGES_URL`, `GEMINI_MODELS_URL`, `DOOP_IMAGE_ROUTER_MODEL`, `GEMINI_API_KEY`, `ARK_API_KEY` entfernen, sofern kein anderer produktiver Pfad sie nutzt — `OPENAI_API_KEY` nur entfernen, wenn außer dem Bildpfad nichts ihn liest; der Boot-Guard in `server/prowin/guard.ts` prüft weiterhin die rohen Namen)
- Modify: `.env.example`, `src/components/ImageModelCard.tsx` (Text passt zum einen zentralen Modell), `tests/imageGen.test.ts` (neu schreiben für Magnific), weitere Tests, die alte Bildprovider-Pfade erwarten
- Modify: `server/prowin/imagePrompt.ts` wird in Task 3 erstellt — hier noch nicht.

**Requirements:**

- AC TASK-39 #1: `magnific-one` ist der einzige Eintrag in `IMAGE_MODELS`; OpenAI/Gemini/Ark-Bildpfade sind aus produktivem Code und Konfiguration entfernt (`grep -rn "generativelanguage\|bytepluses\|image_generation" server shared src` liefert keine produktiven Treffer).
- AC TASK-39 #2: Ergebnis landet weiterhin über `assets.createAsset` (→ `storage.ts`) als Asset; `generateImage()` bleibt die einzige Stelle, die Magnific aufruft.
- AC TASK-39 #3: Tests für Erfolg (Asset-Bytes WebP, Breite/Höhe), Fehler, Timeout und Asset-Persistenz (`createAsset` mit gestubbtem Storage wie in bestehenden Asset-Tests).
- Alte gespeicherte Präferenzen (`gpt-image-2` etc.) werden als „keine Präferenz“ gelesen (bestehendes Verhalten in `imagePrefs.ts` beibehalten und testen).
- `generateImage` darf in diesem Task noch direkt von MCP/Resident aufgerufen werden; die Freigabepflicht kommt in Task 5.

**Verification:** `bun run typecheck`, `bun run lint`, `bun run test -- tests/imageGen.test.ts tests/mcp-tools.test.ts tests/bootGuard.test.ts`.
Commit: `feat(prowin): make magnific one the only image model`.

---

### Task 3: Bildprompt-Filter und Prompt-Aufbau (TASK-40 #2, #3 Suffix)

**Files:**

- Create: `server/prowin/imagePrompt.ts`
- Create: `tests/imagePrompt.test.ts`

**Requirements (Spec E-8, E-9):**

- `collectPiiContext(canvas, people: string[])`: sammelt Texte aller Elemente mit `data-od-role="contact"` oder `"date"` aus allen Frames
  (vorhandene HTML-/Template-Parser nutzen, z. B. `collectFrameTags`/`parseTemplateField` aus `shared/prowin/templateAttributes.ts`
  bzw. die Textextraktion, die der Template-Guard verwendet — keinen neuen HTML-Parser bauen) plus Personennamen.
- `sanitizeImagePrompt(raw, context)` → `{ prompt: string; removed: number }`: entfernt E-Mail/Telefon/IBAN (Regex aus
  `server/prowin/redact.ts` wiederverwenden, ggf. dort exportieren), Datumsangaben (`d.m.yyyy`, `dd.mm.yy`, ISO), deutsche Straßen
  (`…straße/strasse/str./weg/gasse/platz/allee/ring/damm <Nr>`) und `PLZ Ort`, Kontext-Texte ganz, zeilen-/kommaweise und als
  Einzelwörter ≥ 3 Zeichen mit großem Anfangsbuchstaben (case-insensitiv, Wortgrenzen, Unicode-sicher), Personennamen ganz und
  als Einzelteile ≥ 3 Zeichen. Whitespace/Satzzeichen danach normalisieren.
- `buildMagnificPrompt(sanitized)`: `<Motiv>. <BRAND_IMAGERY>. no text, no letters, no logos, no watermarks`; Motiv wird gekürzt,
  sodass Gesamtlänge ≤ 2000; leeres Motiv → Fehler „Der Bildprompt enthält nach dem Entfernen personenbezogener Daten kein Motiv mehr.“
  `BRAND_IMAGERY`: ein fester englischer Satz aus `DESIGN-prowin.md` § 7 (helle ruhige Alltagsszenen, weiches Tageslicht, Platz für Text,
  keine Produkte/Verpackungen/Etiketten, keine realen Personen als Kundin dargestellt) mit Quellkommentar.
- Tests enthalten contact- und date-Felder in Frame-HTML, Freitext mit Name, Telefon (+49/0-Formate), E-Mail, IBAN, Straße, PLZ-Ort,
  Datum; Nicht-PII-Designwörter bleiben (z. B. „Küche“, „Tageslicht“, Hex-Farben `#0077d3`, Zahlen wie „3 Gläser“); Suffix exakt am Ende,
  Länge ≤ 2000 bei sehr langem Input.

**Verification:** `bun run test -- tests/imagePrompt.test.ts tests/redact.test.ts` (falls vorhanden), typecheck, lint.
Commit: `feat(prowin): filter personal data from image prompts`.

---

### Task 4: Bildanfragen — Datenmodell, Dienst, Routen (TASK-40 #1, #3 Limits)

**Files:**

- Create: `server/db/migrations/0043_image_requests.sql` + Journal-/Snapshot-Eintrag wie bei bisherigen Migrationen (über `npx drizzle-kit generate` aus `server/db/schema.ts`; Stil von 0041/0042 übernehmen)
- Modify: `server/db/schema.ts` (Tabelle `imageRequests` laut Spec § 4)
- Create: `server/prowin/imageRequests.ts` (Dienst)
- Create: `server/prowin/imageRequestRoutes.ts` (Express-Router; in `server/index.ts` nur einhängen)
- Modify: `server/env.ts` (`IMAGE_GENERATIONS_PER_DAY` Default 50, `IMAGE_GENERATIONS_PER_USER_PER_DAY` Default 10; nicht-negative Ints)
- Modify: `shared/prowin/` neue Datei `imageRequests.ts` mit dem geteilten Typ `ImageRequest` (für Client) und Raum-Event-Typ
- Create: `tests/imageRequests.test.ts`

**Requirements (Spec E-2…E-6, §§ 4–5):**

- `createImageRequest({ canvasId, ownerId, requestedBy, prompt, aspect })`: Kontext laden, filtern+bauen (Task 3), max. 20 offene je Canvas,
  speichern `pending`, Raum-Event an Canvas-Clients senden (bestehenden Broadcast-Mechanismus des Raums nutzen, wie andere Canvas-Events).
- `confirmImageRequest(canvasId, requestId, user)`: atomarer Übergang nur aus `pending`/`failed` → `running` (bedingtes UPDATE, damit
  Doppelklick/zwei Tabs nur einen Lauf starten); Prüfung Tageslimits (instanz/person, rollierend 24 h über `confirmed_at`) und
  `MCP_GENERATIONS_PER_MIN` pro Person; startet Hintergrundjob, gibt sofort zurück.
- Hintergrundjob: Prompt erneut filtern (Defense in Depth), `generateImage()` → `createAsset` → `completed` mit `asset_id/asset_ext`;
  Fehler → `failed` mit festem deutschem Text je `MagnificError.code`; Raum-Event bei jedem Statuswechsel. Analytics `image_generated`
  nur bei Erfolg, ohne Prompt.
- `cancelImageRequest`: nur aus `pending`/`failed` → `cancelled`.
- Boot-Recovery: `running` → `failed` („Durch Neustart unterbrochen — nicht erneut gesendet.“), nie automatisch neu senden.
- Routen (alle unter Canvas-Zugriffsprüfung `requireCanvas`):
  `GET /api/canvases/:id/image-requests` (neueste 50), `POST …/:rid/confirm` (202), `POST …/:rid/cancel`.
  Confirm/Cancel nur mit Browser-Session: abweisen (403), wenn die Anfrage per Bearer-/Agent-/MCP-Token authentifiziert ist
  (prüfe, wie `server/index.ts`/`server/auth.ts` Session vs. Token unterscheiden, und nutze dieselbe Unterscheidung), und wenn der
  `Origin`-Header fehlt oder nicht der Instanz-Origin entspricht.
- Öffentliche Route `GET /ir/:rid` (UUID-validiert): pending/running/failed/cancelled → neutrales SVG mit Text „Bild wartet auf Freigabe“
  bzw. passendem Status, `Cache-Control: no-store`, CSP-kompatibel; completed → 302 auf `/a/<asset_id>.<ext>` mit `Cache-Control: no-store`
  (oder gleiche Bytes wie `/a/`); unbekannt → 404.
- Tests (gestubbtes `generateImage`): Anlegen filtert PII, Limit 20 offene, Confirm startet genau einen Lauf bei parallelen Klicks,
  Tageslimit instanz/person inkl. `0` = gesperrt, Per-Minute-Limit, Bearer/ohne Origin → 403 ohne Lauf, Timeout-Fehler → `failed`,
  Erfolg → Asset + `/ir/` liefert Redirect, Boot-Recovery, Cancel.

**Verification:** `bun run typecheck`, `bun run lint`, `bun run test -- tests/imageRequests.test.ts`.
Commit: `feat(prowin): require explicit confirmation for image requests`.

---

### Task 5: Agent- und MCP-Pfad auf Bildanfragen umstellen

**Files:**

- Modify: `server/mcp.ts` (`generate_image` ruft `createImageRequest`, nie `generateImage`)
- Modify: `server/resident.ts` (`generate_image`-Tool ebenso; `MAX_IMAGES_PER_RUN` zählt angelegte Anfragen)
- Modify: `server/guide.ts` bzw. die Stellen, an denen die Tool-Beschreibung/Agent-Anleitung `generate_image` erklärt
- Modify: `tests/mcp-tools.test.ts` und Resident-Tests, die `generate_image` abdecken

**Requirements:**

- Tool-Antwort (beide Pfade): `{ ok: true, status: 'pending_confirmation', request_id, url: '<BETTER_AUTH_URL>/ir/<id>', usage: '<img src="…" alt="" style="object-fit: cover">', note }`;
  `note` (englisch, an den Agent): Bild wird erst nach Klick eines Menschen erzeugt; Platzhalter-URL jetzt einbetten, sie zeigt das Bild
  nach der Freigabe automatisch; nicht erneut anfragen; Text gehört ins HTML.
- Beschreibung beider Tools: kostet echtes Geld, nur bei echtem Bedarf, ein durchdachter Prompt, keine Personen-/Kontaktdaten, kein Text im Bild;
  `quality` wird ignoriert (feste Qualität).
- MCP-Rate-Limit `MCP_GENERATIONS_PER_MIN` bleibt auf dem Anlegen.
- Test: Ein MCP- und ein Resident-Aufruf von `generate_image` lösen **keinen** Fetch an `api.magnific.com` aus (Transport-Spy), legen genau eine
  `pending`-Anfrage an und liefern die `/ir/`-URL; es gibt kein MCP-Tool, dessen Name `confirm`/`approve` für Bilder enthält.

**Verification:** `bun run typecheck`, `bun run lint`, betroffene Tests.
Commit: `feat(prowin): route agent image generation through confirmation`.

---

### Task 6: Freigabe-UI im Canvas

**Files:**

- Create: `src/prowin/ImageRequestsPanel.tsx` (+ ggf. `src/prowin/imageRequests.ts` für API/Store-Logik)
- Modify: minimale Einhängepunkte im Canvas-Chrome (z. B. dort, wo Activity-/Comments-Panels eingehängt sind) und im Raum-Client für das Event
- Modify: Frame-Neuladen für Frames, deren HTML `/ir/<rid>` enthält, wenn eine Anfrage `completed` wird (bestehenden Reload-/Remount-Mechanismus von `FrameView` nutzen)
- Create: `tests/imageRequestsPanel.test.tsx`

**Requirements:**

- Panel/Abschnitt „Bildanfragen“ zeigt je Anfrage: angefragt von, Zeit, **exakt den bereinigten Prompt, der gesendet wird**, Format, Status.
- Aktionen: „Generieren“ (primär) und „Verwerfen“; bei `failed` „Erneut generieren“ mit Hinweis, dass das erneut kostet. Während `running` Fortschritt.
- Hinweiszeile: „Jede Generierung verursacht Kosten bei Magnific. Persönliche Daten werden vor dem Senden entfernt.“ und „Bilder erzeugt mit Magnific“.
- Fehlertexte vom Server (feste deutsche Texte) anzeigen; Limit-Fehler verständlich.
- Indikator (Badge/Zähler) für offene Anfragen an der Stelle, über die man das Panel öffnet.
- Nur Design-System-Primitiven (`Button`, `Badge`, `Card`, `List`, …), Tokens, keine Hex-Farben; ESLint-Regeln einhalten.
- Tests: Rendern pending/running/completed/failed, Klick auf Generieren ruft `POST …/confirm` genau einmal (Button während Request deaktiviert), Verwerfen, Raum-Event aktualisiert Liste.

**Verification:** `bun run typecheck`, `bun run lint`, `bun run test -- tests/imageRequestsPanel.test.tsx`.
Commit: `feat(prowin): add image request confirmation panel`.

---

### Task 7: Egress-Erweiterung, M5-Abnahme und Dokumentation (TASK-41, TASK-84 vorbereitet)

**Files:**

- Modify: `tests/fixtures/ai-egress.mjs` (Allowlist um exakt `POST https://api.magnific.com/v1/ai/magnific-one` und `GET https://api.magnific.com/v1/ai/magnific-one/<uuid>` mit `redirect: 'error'` erweitern; alles andere bleibt blockiert)
- Modify: `tests/aiEgress.test.ts` (Magnific-Pfade erlaubt; `api.magnific.com` andere Pfade, `http:`, fremde Hosts, `api.openai.com`, `generativelanguage.googleapis.com`, `ark.ap-southeast.bytepluses.com`, `api.freepik.com` blockiert)
- Create: `tests/m5Acceptance.test.ts`: repräsentativer Ende-zu-Ende-Lauf mit Egress-Journal und simuliertem Magnific-Transport:
  Agent legt Anfrage an → kein Request; Freigabe → genau ein POST + GETs nur an erlaubte Ziele → Asset vorhanden, `/ir/` zeigt es;
  PII aus contact/date-Feldern fehlt im gesendeten Prompt; Timeout → `failed`, kein zweiter POST; Tageslimit → kein Request.
- Create: `docs/prowin/m5-abnahme.md` (Abnahmematrix TASK-39/40/41 je AC mit Beleg: Testdatei/Testname, Grenzen; offene Punkte: bezahlter Live-Lauf, TASK-84-Nachweise, Ergebnis-Host E-7)
- Create: `docs/prowin/magnific-anfrage-entwurf.md` (Entwurf der Anfrage an `rpd@magnific.com` für TASK-84 AC1–AC3, deutsch + englischer Mailtext; nicht versenden)
- Create: `docs/prowin/magnific-live-runbook-m5.md` oder Abschnitt in m5-abnahme.md: genau ein bezahlter Lauf über die echte UI nach Nutzerfreigabe, Credit-Stand vorher/nachher
- Modify: `docs/prowin/doop-fork-umsetzung.md` (§ 11 Überschrift/Status auf umgesetzt, § 7.6 Punkt 2 Magnific-Ziele, Changelog), `docs/prowin/egress-pruefung.md`, `docs/prowin/datenfluss-ki.md` (Bildprompt-Fluss), `docs/prowin/magnific-pruefung.md` (Status-Hinweis auf TASK-39/40), `docs/prowin/analytics-events.md` falls `image_generated` sich ändert, `.context/TECHSTACK.md` (kurzer Absatz Bildpfad), `backlog/decisions/` (neue Entscheidungsdatei mit E-1…E-12, Stil der vorhandenen Dateien)
- Modify: `backlog/tasks/task-39…`, `task-40…`, `task-41…`, `task-84…` (AC-Haken nur wo belegt; Implementation Notes; Status: 39/40 Done, 41 und 84 In Progress mit klar benannten Nutzer-Blockern)

**Requirements:** Nichts als verifiziert behaupten, was nur simuliert ist; Evidenzklassen wie in `magnific-pruefung.md`. Doc-Lint (`bun run doc-lint` o. ä. laut package.json) und `bun run format:check` grün.

**Verification:** `bun run test -- tests/aiEgress.test.ts tests/m5Acceptance.test.ts`, typecheck, lint, format:check, doc-lint.
Commit: `docs(prowin): record m5 acceptance and magnific egress`.

# M5 — Bilder über Magnific (TASK-39, TASK-40, TASK-41, TASK-84)

**Stand:** 01.12.2026 · **Quellen:** Umsetzung §§ 7.6, 11, 14; Referenz R4.4–R4.6;
[magnific-pruefung.md](../../prowin/magnific-pruefung.md); `DESIGN-prowin.md` § 7.

Entscheidungen in diesem Dokument hat der Controller im Auftrag des Nutzers getroffen
(Auftrag vom 01.12.2026: „Entscheidungen in meinem Namen treffen und dokumentieren“).
Sie sind mit **E-n** markiert und im Backlog-Entscheidungsprotokoll gespiegelt.

## 1. Ziel

Magnific One ersetzt die OpenAI-/Gemini-/Ark-Bildpfade als einziges Bildmodell. Kein Agent und kein
MCP-Client kann einen kostenpflichtigen Magnific-Request auslösen: Agenten legen nur eine
**Bildanfrage** an, die ein Mensch im Browser ausdrücklich freigibt. Der Prompt wird vor dem
Speichern und erneut vor dem Senden von personenbezogenen Daten bereinigt.

## 2. Verifizierte API (aus magnific-pruefung.md § 3, nicht erweitern)

- Basis `https://api.magnific.com`, Header `x-magnific-api-key`.
- `POST /v1/ai/magnific-one` → `data: { task_id (UUID), status, generated[] }`.
- `GET /v1/ai/magnific-one/{task-id}`; Status `CREATED | IN_PROGRESS | COMPLETED | FAILED`.
- `prompt` 1–2000 Zeichen. Dokumentierte Fehler 400/401/500/503.
- Feste Konfiguration (**E-1**): `mode: 'quality'`, `quality: 'medium'`, `resolution: '1k'` —
  die einzige live geprüfte Konfiguration, ein Bild pro Lauf. `aspect_ratio` nur mit Werten, die das
  offizielle OpenAPI-Schema belegt (`1:1` ist live belegt). Lassen sich Quer-/Hochformat-Werte nicht
  aus dem OpenAPI belegen, fallen alle Formate auf `1:1` zurück und das wird dokumentiert.

## 3. Entscheidungen

- **E-1 Feste Qualitätsstufe:** siehe § 2. Das bisherige `quality`-Argument der Tools bleibt aus
  Kompatibilitätsgründen im Schema, wird aber ignoriert (Beschreibung sagt das).
- **E-2 Bestätigungsmodell „Bildanfrage“:** `generate_image` (MCP und Resident) legt eine
  Bildanfrage mit Status `pending` an und gibt sofort `request_id` und eine **stabile Bild-URL**
  `<BETTER_AUTH_URL>/ir/<request_id>` zurück. Der Agent bettet diese URL ein. Bis zur Freigabe liefert
  sie einen neutralen SVG-Platzhalter („Bild wartet auf Freigabe“, `Cache-Control: no-store`),
  danach die Bytes des gespeicherten Assets. Dadurch muss der Server nach der Freigabe keine Frames
  umschreiben (keine Kollision mit Template-Guard/Brand-Normalisierung).
- **E-3 Wer darf freigeben:** jede angemeldete Person mit dauerhaftem Zugriff auf die Arbeitsfläche
  (Eigentümer, Mitglieder, Workspace-Mitglieder; **nicht** Besucher, die nur über `linkAccess = 'edit'`
  Zugriff haben; Verwerfen genügt normaler Schreibzugriff), **nur über die Browser-Session**
  (Cookie). Bearer-/MCP-OAuth-Token, Agent-Keys und Resident-Läufe werden abgewiesen; es gibt kein
  MCP- oder Agent-Tool zum Freigeben. Zusätzlich `Origin`-Prüfung gegen die Instanz-Origin.
- **E-4 Kostenkontrolle ohne Creditpreis:** Der Creditpreis ist unbelegt (TASK-84), daher
  zählbasierte Limits: `IMAGE_GENERATIONS_PER_DAY` (instanzweit, Default 50) und
  `IMAGE_GENERATIONS_PER_USER_PER_DAY` (Default 10), rollierend 24 h, gezählt ab der Freigabe.
  `MCP_GENERATIONS_PER_MIN` gilt für das Anlegen von Anfragen (pro Owner/Agent) **und** für
  Freigaben (pro Person). Höchstens 20 offene Anfragen pro Arbeitsfläche. `0` bei einem Tageslimit
  sperrt die Generierung vollständig.
- **E-5 Keine Doppelabrechnung:** Ein POST pro Freigabe, nie wiederholt. Eine Anfrage, die beim
  Serverstart noch `running` ist, wird `failed` („durch Neustart unterbrochen“) und nicht neu
  gesendet. Erneute Freigabe einer fehlgeschlagenen Anfrage ist eine neue, gezählte Freigabe.
- **E-6 Polling:** Intervall 3 s, Gesamtdeadline `MAGNIFIC_TIMEOUT_MS` (Default 180 000), 30 s pro
  HTTP-Request inkl. Body, `redirect: 'error'`, Antworten ≤ 64 KiB. Ergebnis-Download nur für
  `https:`-URLs über `fetchRemote` (SSRF-Schutz), danach `sharp` → WebP → `createAsset`.
- **E-7 Ergebnis-Host:** Der Host der Ergebnis-URL ist nicht live beobachtet. Der Download ist
  ein Asset-Abruf ohne Nutzerdaten (wie Bildsuche) und liegt außerhalb der KI-Egress-Allowlist;
  das wird im Egress-Nachweis als offene Lücke benannt.
- **E-8 PII-Filter (Adapter, nicht Agent-Prompt):** entfernt (nicht ersetzt) E-Mail, Telefon, IBAN
  (Regex aus `redact.ts`), deutsche Straßen-/PLZ-Ort-Muster, die Texte aller `data-od-role="contact"`
  und `data-od-role="date"`-Elemente der Arbeitsfläche (ganz, zeilen-/kommaweise und als
  Einzelwörter ≥ 3 Zeichen mit Großbuchstaben) sowie die Namen der Personen mit Zugriff auf die
  Arbeitsfläche (Owner, Mitglieder, anfragende Person). Datumsangaben (`12.03.2026`, `2026-03-12`)
  werden ebenfalls entfernt. Bleibt danach kein Motiv übrig, wird die Anfrage abgelehnt.
- **E-9 Prompt-Aufbau:** `<bereinigtes Motiv>. <Bildsprache-Zeile>. no text, no letters, no logos,
no watermarks` — Suffix immer zuletzt, Gesamtlänge ≤ 2000 (Motiv wird gekürzt, nie das Suffix).
  Bildsprache-Zeile als fester englischer Satz aus `DESIGN-prowin.md` § 7 (Brand-Kit-Fallback, Q5
  bleibt offen).
- **E-10 Attribution vorsorglich:** Panel und Freigabeknopf zeigen „Bilder erzeugt mit Magnific“,
  bis TASK-84 die Pflicht aus API Terms § 7.1 klärt.
- **E-11 Registry:** `IMAGE_MODELS = [{ id: 'magnific-one', provider: 'magnific' }]`,
  `DOOP_IMAGE_MODEL` Default `magnific-one`. Die Env-Variablen `GEMINI_MODELS_URL`, `ARK_IMAGES_URL`,
  `DOOP_IMAGE_ROUTER_MODEL` entfallen; `OPENAI/GEMINI/ARK_API_KEY` bleiben nur noch als vom
  Boot-Guard verbotene Namen bekannt. `MAGNIFIC_API_KEY` ist neu; die Basis-URL ist fest.
  Gespeicherte Bildmodell-Präferenzen alter IDs lesen sich weiter als „keine Präferenz“.
- **E-12 Kein bezahlter Live-Lauf ohne neue Freigabe:** Die Umsetzung und die M5-Abnahme nutzen
  simulierte Magnific-Antworten. Ein echter, kostenpflichtiger Lauf (TASK-41 AC1-Nachweis) und
  die Anbieter-Nachweise aus TASK-84 brauchen den Nutzer (Kosten, Korrespondenz mit Magnific).
  Beide werden vorbereitet (Runbook, Anfrage-Entwurf) und als offen dokumentiert, nicht behauptet.

## 4. Datenmodell

Tabelle `image_requests` (Migration `0043_image_requests`): `id` (UUID), `canvas_id`, `owner_id`
(Zahler/Owner, nullable), `requested_by` (Anzeigename Agent/Person), `prompt` (bereinigt, so wie er
gesendet wird), `aspect`, `status` (`pending|running|completed|failed|cancelled`), `error`
(fester deutscher Text, nie Provider-Rohtext), `asset_id`, `asset_ext`, `confirmed_by` (User-ID),
`confirmed_at`, `created_at`, `updated_at`. Indizes auf `canvas_id` und `confirmed_at`.

## 5. Abläufe

1. Agent ruft `generate_image` → Rate-Limit → PII-Filter → Anfrage `pending` → Antwort mit
   `request_id`, `url`, Hinweis „wartet auf Freigabe durch einen Menschen; Platzhalter einbetten,
   nicht erneut anfragen“. Raum-Event `image_request` an alle Clients.
2. Person klickt „Generieren“ → `POST /api/canvases/:id/image-requests/:rid/confirm` → Session-,
   Origin-, Canvas-, Rate- und Tageslimit-Prüfung → `running` (atomar nur aus `pending`/`failed`) → 202. Hintergrundjob: Filter erneut, POST, Polling, Download, Asset, `completed` + Raum-Event.
3. Clients aktualisieren die Liste und laden Frames neu, deren HTML `/ir/<rid>` enthält.
4. „Verwerfen“ setzt `cancelled` (nur aus `pending`/`failed`).

## 6. Nicht im Umfang

Webhooks, Draft-Modus, Referenzbilder, Brand-Kit-Anbindung, Stockfoto-Entscheidung, Animation,
Hintergrundentfernung. Keine neue LLM-Abstraktion; Requesty bleibt unberührt.

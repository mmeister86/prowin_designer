# Referenzboards: Stilquelle in drei Ebenen

Stand: 03.12.2026. Entwurf, vom Nutzer im Gespräch festgelegt (Ebenen, Sichtbarkeit, Variante A);
als „meine Entscheidung“ markierte Punkte hat der Entwurfsautor gesetzt und können korrigiert werden.

## Warum

Die Agent-Entwürfe wirken amateurhaft, unter anderem weil der Agent auf neuen Arbeitsflächen kein
visuelles Vorbild hat. Echte proWIN-Seiten (Weihnachtsshopping-Cover, I-DROP-Flyer) liegen nur als
angeheftete Referenzen auf einer einzelnen Arbeitsfläche (`hDlVVo_PCg`) und gelten nirgends sonst.
Ziel: Was auf einem Referenzboard liegt, ist für den Agenten automatisch Stilvorlage, auf jeder
Arbeitsfläche. Wer Material ergänzt (eigene Flyer, Magnific-Backdrops, Inhalte aus dem Magnific-Brand-Kit
als Bild), lenkt damit den Stil künftiger Entwürfe, ohne Prompts anzufassen.

## Die drei Ebenen (vom Nutzer festgelegt)

| Ebene              | Pflegt                                               | Sieht                                | Agent nutzt sie für                        |
| ------------------ | ---------------------------------------------------- | ------------------------------------ | ------------------------------------------ |
| proWIN (kuratiert) | Instanz-Admins                                       | alle angemeldeten Personen           | jeden Auftrag                              |
| Team               | Teamleitung = Workspace-Rolle `owner` oder `creator` | direkte Mitglieder dieses Workspaces | Aufträge von Mitgliedern dieses Workspaces |
| Privat             | die Person selbst                                    | nur sie                              | ihre eigenen Aufträge                      |

- Beraterinnen erhalten die kuratierte Sammlung beim Onboarding, können sie nicht löschen oder ändern,
  aber ihr privates Board beliebig ergänzen. Person X sieht nie das private Material von Person Y.
- Team = Workspace. Eine Person in mehreren Workspaces bekommt das Material aller ihrer Teams.
  Material wandert nicht durch mehrere Ebenen der Downline: nur direkte Mitglieder.
- „Der Agent“ arbeitet für die Person, die den Auftrag gab (`requesterId` im Resident-Lauf). Arbeiten
  zwei Personen auf einer Arbeitsfläche, gilt das Material der Auftraggeberin; die andere sieht nur das
  Ergebnis.

## Ziele, Nicht-Ziele, Anti-Ziele

Ziele

- Board-Inhalte wirken **live**: Ergänzt proWIN oder die Teamleitung ein Board, nutzt der nächste
  Agent-Lauf aller Berechtigten das neue Material. Keine Kopie beim Onboarding.
- Material hinzufügen wie heute: Bilder auf das Board ziehen oder einfügen, Entwürfe hineinkopieren.
- Der Resident-Agent findet passende Referenzen auch dann, wenn Frames Dateinamen wie `IMG_1234.jpg` tragen.

Nicht-Ziele (diese Version)

- Schlagworte, Suche, Filter (Variante B, später nachrüstbar).
- Externe MCP-Agenten bekommen die Boards nicht (heute liefert ihr `get_reference` nur Text);
  bestehende angeheftete Referenzen pro Arbeitsfläche bleiben für sie wie gehabt.
- Ausblenden einzelner kuratierter Stücke durch Beraterinnen.
- Export oder API-Anbindung des Magnific-Brand-Kits (gibt es laut Magnific-Doku nicht).
- Magnific-`reference_images` aus den Boards (Boards enthalten Katalogseiten mit Text, Logos,
  Packshots; Rechte und Öffentlichkeit offen, siehe Gespräch vom 03.12.).

Anti-Ziele (wäre ein Fehlschlag, auch wenn es technisch läuft)

- Privates oder Team-Material erscheint bei Personen außerhalb dieser Ebene, in UI, API oder in
  Agent-Läufen fremder Auftraggeberinnen.
- Beraterinnen können das kuratierte Board oder ein Team-Board ihrer Teamleitung verändern.
- Ein großer Board-Inhalt bläht jeden Agent-Lauf auf (alle Bilder bei jedem Lauf mitschicken).

## Gewählter Ansatz: Variante A, Boards sind Arbeitsflächen

### Erwogene Varianten

- **A) Referenzboards als Arbeitsflächen (gewählt).** Jede Ebene ist eine normale Arbeitsfläche mit
  einer Board-Markierung. Nutzt Upload, Bildframes, Darstellung und Echtzeit. Neu: Markierung,
  Sichtbarkeit, Onboarding-Board, Einsammeln für den Agenten. Nachteil: Boards können sich mit
  Nicht-Referenzen füllen; bei sehr vielen Frames wählt der Agent aus einer Übersicht.
- **B) Eigene Referenzbibliothek** (Tabelle, Schlagworte, Bibliotheksansicht, Admin-Seite). Sauber
  filterbar, aber viel neue UI und keine freie Board-Ansicht. Verworfen für jetzt.
- **C) Anheften mit Ebene erweitern.** Nutzt den Anheften-Ablauf, bleibt aber bei Kopien ohne Ort
  zum Durchblättern und Ergänzen. Verworfen.

### Kernproblem: Lesen ohne Schreiben (meine Entscheidung)

doop kennt keinen Nur-Lese-Zugriff auf Arbeitsflächen: Wer eine Arbeitsfläche öffnen darf, darf sie
auch ändern (`server/access.ts:27` `canAccessCanvas`); Workspace-Mitglieder dürfen jede
Workspace-Arbeitsfläche ändern. Ein Nur-Lese-Editor wäre ein großer Umbau. Deshalb:

- **Board-Arbeitsflächen werden nur von denen geöffnet, die sie pflegen.** Das proWIN-Board gehört
  einem Admin, ein Team-Board der Teamleitung, das private Board der Person. Team-Boards liegen
  **nicht** im Workspace (sonst hätten alle Mitglieder Schreibzugriff), sondern im persönlichen
  Bereich der Teamleitung und tragen den Workspace nur als Board-Zuordnung.
- **Alle anderen sehen Boards als Nur-Lese-Galerie**: ein neuer Bereich „Referenzen“ im
  Seitenpanel des Editors (neben „Designwissen“), gruppiert nach proWIN / Team <Name> / Meins,
  mit Vorschaubildern der Frames über die bestehenden Frame-Previews (`/i/<frameId>.png`,
  `server/previews.ts`). Klick vergrößert das Bild. „Meins“ und Boards, die man pflegt, haben
  zusätzlich „Board öffnen“.
- Die Galerie-Route liefert nur Boards, die die anfragende Person nach der Tabelle oben sehen darf.
  Vorschaubilder müssen dieselbe Prüfung durchlaufen, nicht nur die Liste (siehe Grenzen).

### Wer ein Board bearbeiten darf (meine Entscheidung, nach Builder-Prüfung)

- Bearbeiten richtet sich **live nach der aktuellen Rolle**, nicht nach dem Eigentum:
  proWIN-Boards bearbeiten alle Instanz-Admins, ein Team-Board alle `owner`/`creator` seines
  Workspaces, ein privates Board nur seine Eigentümerin. Umsetzung als ein dünner Einhängepunkt in
  `canAccessCanvas` (`server/access.ts`): Ist die Arbeitsfläche ein Board, entscheidet allein
  `isBoardMaintainer` aus `server/prowin/referenceBoards.ts`; die üblichen Zweige (Eigentum,
  Mitglieder, Workspace, Link) gelten für Boards nicht.
- Folge: Verliert eine Teamleitung ihre Rolle oder verlässt sie den Workspace, verliert sie sofort
  den Bearbeitungszugriff; das Board dient dem Team weiter und wird von den aktuellen Teamleitungen
  gepflegt. Ein Eigentümerwechsel ist dafür nicht nötig.
- **Boards sind gegen Teilen gesperrt:** Link-Bearbeitung, Einladungen als Mitglied und das
  Verschieben in einen Workspace werden für markierte Arbeitsflächen serverseitig abgelehnt (Guards in
  den bestehenden Teilen-, Einladungs- und Verschiebe-Routen). Eine Arbeitsfläche, die bereits
  geteilt ist oder in einem Workspace liegt, kann nicht markiert werden.
- Externe MCP-Agenten eines Maintainers dürfen ein Board bearbeiten, weil sie mit dessen Rechten
  arbeiten; das ist gewollt.

### Datenmodell (meine Entscheidung)

Neue Tabelle `reference_boards` (Migration 0044), proWIN-Code in `server/prowin/referenceBoards.ts`:

- `canvas_id` (PK, verweist auf `canvases.id`, Löschen der Arbeitsfläche löscht die Markierung)
- `scope`: `prowin` | `team` | `personal`
- `workspace_id`: nur bei `team`, Pflicht dort
- `created_by`, `created_at`
- Eindeutigkeit: höchstens ein `personal`-Board je Eigentümerin, höchstens ein `team`-Board je
  Workspace. Mehrere `prowin`-Boards sind erlaubt (z. B. „Kampagnen“, „Reinigung“).

Die Arbeitsfläche selbst bleibt eine normale Zeile in `canvases`; der Core bekommt nur dünne
Einhängepunkte (Projektregel).

### Anlegen und Pflegen

- **proWIN:** Admins markieren eine bestehende eigene Arbeitsfläche als proWIN-Board (und heben die
  Markierung auf) über eine Admin-Route; im Editor-Menü der Arbeitsfläche für Admins sichtbar. Die
  bestehende Referenz-Arbeitsfläche `hDlVVo_PCg` wird so zum ersten proWIN-Board (Betriebsschritt,
  kein Code). Stand 03.12.: Sie hat eine Eigentümerin, liegt in keinem Workspace, ist nicht geteilt;
  das Eigentümerkonto ist **kein** Admin. Vor dem Markieren das Konto über `ADMIN_EMAILS` zum Admin
  machen (oder die Arbeitsfläche einem Admin übertragen).
- **Team:** Workspace-`owner`/`creator` legen in den Workspace-Einstellungen das Team-Board an; es
  entsteht als neue Arbeitsfläche außerhalb des Workspaces, verknüpft über `workspace_id`. Eigentum
  ist nur Speicherort; wer bearbeiten darf, regelt der Abschnitt oben. Kein Übertragungsmechanismus
  nötig.
- **Privat:** Beim Anlegen des Kontos (`server/auth.ts:374` `user.create.after`, wo heute schon
  „erste Arbeitsfläche“ entsteht) wird zusätzlich „Mein Referenzboard“ angelegt und markiert.
  Bestehende Konten bekommen es beim ersten Öffnen der Galerie (idempotent über die Eindeutigkeit).
- Board-Arbeitsflächen erscheinen in der eigenen Arbeitsflächenliste wie andere auch, mit einem
  Merkmal „Referenzboard“ (Anzeige ist dem Builder überlassen).

### Was der Resident-Agent bekommt

Beim Start eines Laufs ermittelt der Server die für die Auftraggeberin geltenden Boards (proWIN +
Team-Boards ihrer Workspaces + ihr privates Board) und daraus die Frames (ohne Demo-Frames).

- **Kickoff:** eine kurze Liste „Referenzboards“ mit Board-Namen, Ebene und Anzahl Frames, plus die
  Anweisung, vor dem Entwerfen `browse_references` aufzurufen. Keine Bilder im Kickoff (Anti-Ziel).
- **Neues Werkzeug `browse_references`:** liefert **ein** Übersichtsbild (Kontaktabzug) mit
  nummerierten Vorschaubildern aller geltenden Frames, gruppiert nach Ebene, plus eine Textliste
  `Nummer → frame_id, Titel, Board, Ebene`. Bei mehr Frames als in ein Bild passen: seitenweise
  (`page`-Parameter). Damit wählt der Agent nach Aussehen, nicht nach Dateinamen.
- **`get_reference` erweitert:** akzeptiert zusätzlich eine Board-`frame_id` und rendert den
  **aktuellen** Frame (live) über `frameImageBlocks`, wie heute für angeheftete Referenzen. Der Server
  prüft bei jedem Aufruf erneut, dass der Frame zu einem für diese Auftraggeberin geltenden Board
  gehört.
- **Stil vs. Wiederverwendung (vom Nutzer entschieden):** Boards sind Stilvorlage. Wiederverwenden
  darf der Agent nur Bilder vom **privaten Board der Auftraggeberin**, und nur reine Bildframes (ein
  `<img>` bzw. Hintergrundbild, keine gestalteten Seiten). Nur für solche Frames nennt
  `browse_references` die `/a/`-URL zum Einbetten; bei proWIN- und Team-Material und bei gestalteten
  Frames liefert `get_reference` das Bild zum Ansehen und HTML ohne Asset-URLs (maskiert), und der
  Prompt sagt, dass sie nur als Stilvorlage dienen. Wiederverwendete eigene Backdrops brauchen wie
  jedes KI-Bild den Hinweis „Mit Unterstützung von KI erstellt“, wenn sie KI-erzeugt sind.
- **Rangfolge im Prompt:** globale Markenregeln (`DESIGN-prowin.md`) bleiben vorrangig; danach
  angeheftete Referenzen der Arbeitsfläche; danach Boards (privat vor Team vor proWIN, weil eigenes
  Material bewusst lenken soll). Bei Widerspruch zu `DESIGN-prowin.md` gewinnt die Markenregel.
- Ohne `requesterId` (Altaufträge) nur proWIN-Boards.
- Der Local Agent (Creator mit eigenem Claude-Konto) nutzt dieselben Werkzeuge über `execTool`;
  keine Sonderbehandlung.

### Datenschutz

- Board-Bilder gehen nur in Läufen an das Layout-Modell (Requesty EU), deren Auftraggeberin das Board
  sehen darf. Privates Material verlässt den Server nur in eigenen Läufen.
- Frame-HTML der Boards läuft wie heute durch die PII-Redaktion (`runState.redaction`), bevor es
  gerendert oder als Text weitergegeben wird.
- Keine Weitergabe an Magnific.

## Grenzen und Risiken

- **Frame-Vorschauen sind heute öffentlich und unratbar** (`/i/<frameId>.png`, wie `/a/`). Die
  Galerie verlässt sich deshalb nicht auf Geheimhaltung der Vorschau-URLs allein: Liste und
  Vorschaubilder kommen über eine Route, die die Sichtbarkeit prüft. Wer die öffentliche
  `/i/`-URL eines privaten Frames kennt, kann sie weiterhin öffnen; das ist das bestehende Verhalten
  aller Frames und nicht Teil dieses Entwurfs.
- Rechte am Material: Katalogseiten auf dem proWIN-Board sind von der Pressekit-Annahme in
  `DESIGN-prowin.md` § 5 nicht automatisch gedeckt. Sie gehen nur an das Layout-Modell, wie bisher
  auf der Referenz-Arbeitsfläche; die Klärung mit proWIN bleibt offen.
- Einzel-Instanz-Annahmen wie im übrigen Projekt.

## Bei der Umsetzung entschieden (03.12.2026, im Auftrag des Nutzers)

- Team-Board anlegen und proWIN-Board markieren geschieht im Reiter „Referenzen“ statt in den
  Workspace-Einstellungen bzw. im Editor-Menü; so bleibt die UI in `src/prowin/`.
- Admins werden im Speicher gehalten (Boot, Beförderung, Abgleich jede Minute). Eine entzogene
  Admin-Rolle wirkt auf proWIN-Boards nach spätestens 60 Sekunden.
- Veröffentlichen in der Community zählt als Teilen und ist für Boards gesperrt.
- `reference_boards` hat keine Fremdschlüssel (Arbeitsflächen werden asynchron gespeichert);
  verwaiste Markierungen fallen beim Start und beim ersten Zugriff weg.
- Board- und Frame-Namen laufen wie das Frame-HTML durch die PII-Redaktion.

## Dem Builder überlassen

- Darstellung des Merkmals „Referenzboard“ in Listen, Gestaltung der Galerie im Rahmen von
  `.context/DESIGN.md`.
- Raster und Größe des Kontaktabzugs, Seitengröße von `browse_references`, Bildformat.
- Ob die Galerie Vorschauen cached; Route-Namen; Testaufteilung.

## Prüfung

- Wiederverwendung: eigenes privates Bildframe ist einbettbar; proWIN-/Team-Frames und gestaltete
  Frames liefern keine Asset-URL.
- Sichtbarkeitsmatrix als Tests: Admin, Teamleitung, Teammitglied, Mitglied eines anderen Teams,
  Person ohne Team; je Liste, Vorschau und Agent-Werkzeuge (`browse_references`, `get_reference`).
- Live-Wirkung: Frame auf dem proWIN-Board ergänzen → nächster Lauf einer Beraterin sieht ihn.
- Onboarding: neues Konto hat „Mein Referenzboard“; bestehendes Konto bekommt es einmalig.
- `bun run typecheck`, `bun run lint`, die vollständige Suite gemäß `.context/TECHSTACK.md`.

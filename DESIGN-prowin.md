# proWIN gestalten: quellengebundener Projektleitfaden

**TASK-23 · Nutzerentscheidungsstand 26.10.2026 · Redaktion: Edna Mode.**
Diese Datei bündelt die Designrecherche für Beraterinnen, Agent, Design Memory und spätere Magnific-Briefings.

**Runtime-Stand TASK-24 (27.10.2026):** Die vollständige Datei wird beim Serverstart als globale Quelle für beide Resident-Agent-Pfade und den MCP-Guide geladen. Neue und kopierte Arbeitsflächen erhalten ein editierbares `prowin-brand`-Dokument, sofern es bei einer Kopie fehlt. Globale Brand-Regeln haben Vorrang vor widersprechendem lokalem Designwissen; lokale Änderungen und Löschungen bleiben erhalten. Bestehende Arbeitsflächen werden nicht nachgerüstet. Tokens und Fonts werden dadurch nicht implementiert.
Sie ist der gemeinsame Projektleitfaden mit dokumentierten Nutzerentscheidungen, keine Behauptung einer rechtlichen Projektfreigabe durch proWIN.
Belegbasis: veröffentlichte CI Juli 2026 v2.8, aktuelle Magazine und ausgewählte offizielle Aktionsmittel.
Die konkrete visuelle Grammatik lautet: **Alltagsnähe + erkennbares Produkt + große Nutzenheadline + geordnete Information + Beratungsbrücke**.

## 1. Verbindlichkeit lesen und Quellen gewichten

| Status                      | Bedeutung hier                                                            | Konsequenz                                                                                    |
| --------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **1 · CI**                  | Veröffentlichte Vorgabe aus dem Corporate-Design-Guide                    | Als externe Vorgabe dokumentieren; Nutzung und widersprüchliche Werte separat klären.         |
| **2 · Beobachtung**         | In benannten Websites, Anzeigen oder Katalogseiten sichtbar               | Auf diese Stichprobe begrenzen, nicht zur universellen Markenregel erklären.                  |
| **3 · Projektvorschlag**    | Aus Quellen abgeleitete Gestaltung für dieses Projekt                     | Vor Produktion abstimmen; keine Aussage von proWIN.                                           |
| **4 · Offen**               | Fehlende Entscheidung, Nutzungsberechtigung oder widersprüchlicher Befund | Nicht als freigegebenen Default automatisieren.                                               |
| **5 · Projektentscheidung** | Vom Nutzer am 26.10.2026 für dieses Projekt festgelegt                    | Projektseitig übernehmen; weder externe Rechtsfreigabe noch Nachweis einer Runtime-Umsetzung. |

Die CI erklärt ihren Geltungsbereich für Mitarbeitende, Vertriebsorganisationen sowie interne/externe Auftritte auf S. 2.
Die digitale Farbpriorität legt das Projekt in Abschnitt 3 fest; die projektseitige Materialannahme und ihre rechtliche Grenze stehen in Abschnitt 5 ([CI, S. 2](https://prowin.net/files/prowin-data/downloads/texte/proWIN-Corporate-Guideline-de.pdf#page=2)).
Stabiler Einstieg für teils signierte Downloads ist das [offizielle Pressekit](https://prowin.net/de/unternehmen/pressebereich/pressekit).
Alle Seitenangaben unten sind 1-basierte PDF-Seiten; Datumsangaben beziehen sich auf sichtbare Gültigkeit, nicht automatisch auf PDF-Metadaten.

## 2. Markenkern, Tonalität und Sprache

**Beobachtung:** Beratung, Ausprobieren, Erlebnis-/Onlineparty und konkrete Alltagshilfe stehen neben dem Produktverkauf.
Die Startseite siezt; new wellness und I-DROP duzen. Eine allgemeine offizielle Du- oder Sie-Pflicht ist damit nicht belegt
([Startseite](https://prowin.net/de), [Party](https://prowin.net/de/prowin-party/prowin-party-feiern), [new wellness](https://prowin.net/de/produkte/area/new-wellness)).

**Projektvorschlag für Beraterinnen-Werbung:** freundlich, nahbar, kompetent und aktiv; Nutzen zeigen statt Superlative stapeln.

- Einen konkreten Anlass formulieren: Badpflege, Haar-Routine, Kennenlernen oder Vorführung.
- Persönliche Beratung als Angebot, nicht als Druckmittel: „Frag mich nach einer Vorführung“ als redaktioneller Entwurf.
- Pro Werbemittel eine Ansprache wählen; Du für persönliche Einladungen als Projektpräferenz, Sie bei entsprechendem Zielkontext.
- Deutsch schreiben; offizielle Produktnamen und belegte Kampagnentitel nicht eindeutschen.
- Kurze Nutzenheadline, sachliche Details, genau eine vorrangige Handlung; keine erfundenen Wirkungsversprechen.
- „Online-Party: [Wochentag], [Datum], [Uhrzeit]“ bzw. realer Veranstaltungsort; keine pauschal eingesetzte Ortsbehauptung.
- Datum, Wochentag, Uhrzeit und Zugang vor Versand prüfen; „20 Uhr“ ist eine Schreibweise, kein vorgegebener Termin.
- Preise deutsch mit Dezimalkomma und Eurozeichen setzen; Betrag, Grundpreis und Bedingungen aus bestätigter Quelle beziehen.
- Beraterin/Absenderin klar erkennbar machen, ohne den Eindruck einer offiziellen Unternehmenszentrale zu erzeugen.

## 3. Farben: CI-Hexwerte als Projektreferenz übernehmen

**Projektentscheidung (Status 5):** Die folgenden Farbwerte und Token-Namen sind als Referenz im Projekt übernommen; die abgedruckten CI-Hexwerte haben digital Priorität.
Hexwerte wurden wörtlich aus der CI übernommen, nicht aus Bildern gemessen und nicht rechnerisch korrigiert.
Die RGB-Spalte dokumentiert den Quellenkonflikt; sie ist kein zusätzlicher Runtime-Wert. Eine technische Token-Implementierung wird damit nicht behauptet.

| Projekt-Referenztoken (Status 5) | CI-Hex wörtlich (Status 1; digital übernommen) | RGB wie dokumentiert | Quelle                         |
| -------------------------------- | ---------------------------------------------- | -------------------- | ------------------------------ |
| `--prowin-ci-dunkelgrau`         | `#383f48`                                      | 57/64/73             | CI S. 4                        |
| `--prowin-ci-hellblau`           | `#19b4e9`                                      | 23/179/231           | CI S. 4                        |
| `--prowin-ci-blau`               | `#2492d1`                                      | 31/146/209           | CI S. 4                        |
| `--prowin-ci-orange`             | `#f7a412`                                      | 247/164/11           | CI S. 4                        |
| `--prowin-ci-dunkelgruen`        | `#0d9240`                                      | 20/146/65            | CI S. 4                        |
| `--prowin-ci-hellgruen`          | `#4cb04d`                                      | 75/176/77            | CI S. 4                        |
| `--prowin-ci-reinigung-gruen`    | `#4faf4d`                                      | 79/175/77            | CI S. 8                        |
| `--prowin-ci-reinigung-blau`     | `#15679d`                                      | 15/102/158           | CI S. 8                        |
| `--prowin-ci-wellness-orange`    | `#f7a412`                                      | 226/165/40           | CI S. 8                        |
| `--prowin-ci-yourday-gelb`       | `#f7d03f`                                      | 247/208/63           | CI S. 8                        |
| `--prowin-ci-schwarz`            | `#000000`                                      | 0/0/0                | CI S. 8                        |
| `--prowin-ci-pro-nature`         | `#4aa055`                                      | 114/169/79           | CI S. 10, nur textlich erhoben |
| `--prowin-ci-akademie-warmgrau`  | `#847973`                                      | 132/121/115          | CI S. 12, nur textlich erhoben |

Quelle: [CI S. 4/8/10/12](https://prowin.net/files/prowin-data/downloads/texte/proWIN-Corporate-Guideline-de.pdf#page=4); vollständige Druckfarbangaben stehen in der [Markenregel-Notiz](research_notes/proWIN%20Design%20aus%20Werbemitteln/website%20und%20markenregeln.md).

### Zahlenkonflikte nicht als Farbraumkonversion erklären

RGB-Dezimalzahlen wurden zur Gegenprüfung direkt in Hex umgerechnet; das ist keine ICC-/Pantone-/CMYK-Konversion.
S. 4: 57/64/73 ergibt `#394049`, nicht `#383f48`; 247/164/11 ergibt `#f7a40b`, nicht `#f7a412`.
Auch die anderen farbigen RGB/Hex-Paare der S. 4 sind rechnerisch nicht identisch.
S. 8: Reinigungsblau 15/102/158 ergibt `#0f669e`, nicht `#15679d`; Wellnessorange 226/165/40 ergibt `#e2a528`, nicht `#f7a412`.
Der hier selbst betrachtete [S.-8-Bildbeleg](research_notes/proWIN%20Design%20aus%20Werbemitteln/assets/Dana-Scully-CI-v2.8-Seite-8.png) zeigt für Dunkelgrau **56/63/72**, passend zu `#383f48`: nicht mit den S.-4-Zahlen vermischen.
pro nature S. 10: 114/169/79 ergibt `#72a94f`, nicht `#4aa055`; die Druckwirkung wurde nicht geprüft.

| Beobachtete Implementierung (Status 2)                                                               | Ausgelieferte Werte                                              | Unterschied zur CI                       |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------- |
| [Hauptlogo-SVG](https://prowin.net/files/prowin-data/img/logos/prowin/logo-prowin-international.svg) | `#394049`, `#00B6ED`, `#1F92D1`, `#F7A40B`, `#00913F`, `#4FB04D` | Mehrere Abweichungen zu S. 4             |
| [Reinigungslogo-SVG](https://prowin.net/files/prowin-data/img/logos/prowin/logo-prowin-sr.svg)       | `#394049`, `#1e5d96`, `#4eae4d`                                  | Abweichungen zu S. 8                     |
| [new-wellness-SVG](https://prowin.net/files/prowin-data/img/logos/prowin/logo-prowin-nw.svg)         | `#394049`, `#f59c00`                                             | Abweichungen zu S. 8                     |
| Website-CSS, Links/Buttons                                                                           | `#0066b4`, Buttontext `#ffffff`                                  | Webbefund, keine allgemeine Printvorgabe |

SVG-Werte stammen aus XML-Hexliteralen; CSS-Werte aus dem Stylesheet, nicht aus Screenshot-Pixeln.
**Projektentscheidung:** Die abweichenden RGB-/SVG-Befunde bleiben dokumentiert, blockieren die Übernahme der CI-Hexwerte aber nicht; eine externe Farbfreigabe steht dafür projektseitig nicht mehr aus.
Original-Logos nicht umfärben, um sie vermeintlich an die Tabelle anzugleichen.

### Semantik ist eine Projektentscheidung, keine CI-Aussage

| Spätere Rolle              | Zuordnung innerhalb der übernommenen Palette                                        | Umsetzungsstand                    |
| -------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------- |
| `--primary`, `--secondary` | Templatespezifisch je Produktwelt/Kampagne zuordnen; kein globales „primary = grün“ | Konkrete Zuordnung ist Folgearbeit |
| `--accent`                 | Templatespezifisch eine Palettenfarbe für Hervorhebung                              | Konkrete Zuordnung ist Folgearbeit |
| `--background`, `--text`   | Ruhige helle Fläche/dunkler Text, Kontrast im Endformat prüfen                      | Bemusterung ist Folgearbeit        |
| `palette`                  | Passende Auswahl aus der übernommenen Palette, nicht alle Farben gleichzeitig       | Auswahl je Vorlage ist Folgearbeit |

Keine Schatten-, Radius-, Abstands- oder Preisrot-Tokens aus dieser Stichprobe als offizielle CI erfinden.

## 4. Typografie: Medium bewusst zuordnen

| Status       | Familie / Schnitte                                 | Einsatz und Grenze                                                                                                                                                      |
| ------------ | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 · CI S. 13 | Sofia Sans; gezeigt: Light, Medium, Condensed Bold | Print: Headlines, Auszeichnungen und Mengentexte                                                                                                                        |
| 1 · CI S. 13 | Roboto; gezeigt: Light, Medium, Black              | Webauftritt: Headlines und Mengentexte                                                                                                                                  |
| 1 · CI S. 14 | Arial/Helvetica                                    | Genannte Sofia-Sans-Ersatzschriften, nicht bevorzugter neuer Markenstil                                                                                                 |
| 1 · CI S. 14 | Times New Roman/Times                              | Genannte Serifenschriftalternativen; keine eindeutig benannte primäre Serifenschrift                                                                                    |
| 2 · Magazine | Sofia Sans Condensed, verschiedene Schnitte        | PDF-Ressourcen und Textspans in Reinigung S. 1/8/9 und Wellness S. 1/4/5                                                                                                |
| 2 · Magazine | LTKai-Regular / LumiosBrush-Regular                | Brush-Befunde in Reinigung / Wellness. LTKai: OFL 1.1, selbst gehostet. LumiosBrush: kommerziell, im Editor nicht lizenziert → Platzhalter **Kaushan Script** (OFL 1.1) |

Quellen: [CI S. 13–14](https://prowin.net/files/prowin-data/downloads/texte/proWIN-Corporate-Guideline-de.pdf#page=13), [Katalognotiz mit Messmethode](research_notes/proWIN%20Design%20aus%20Werbemitteln/kataloge%20und%20broschueren.md).
**Projektentscheidung (Status 5):** CI als Gestaltungsbasis, Sofia Sans für Print und Roboto für Web übernehmen. Beispiele dienen als Inspiration, nicht jede beobachtete Abweichung als neue Norm.
Der Nutzer berichtet aus erster Hand, dass selbst die Zentrale KI-Inhalte erstellt, die nicht zwingend der CI folgen. Dies ist eine Nutzerangabe, keine unabhängig recherchierte Tatsache und keine globale CI-Ausnahme.
Die CI bezeichnet Sofia Sans und Roboto als kostenlose Google-Fonts; konkrete Dateien, Lizenztexte und Bereitstellung sind Folgearbeit in TASK-25, keine neue Blockade dieses Nutzerentscheids.
**Keine aus PDFs extrahierten Schriftprogramme verwenden.** Ein eingebettetes Subset ist kein Beschaffungs- oder Lizenznachweis.
HTML-gerenderte Social-/Flyergrafiken sind nicht allein wegen HTML ein „Webauftritt“: Zuordnung konkreter Exportvorlagen am Einsatzzweck bemustern. Dies ist Folgearbeit, keine neu abgeleitete offizielle Exportregel.

**Projektvorschlag zur Hierarchie:** Headline dominiert; Nutzen-/Produktzeile folgt; Details und Bedingungen bleiben lesbar.
Kondensierte Schrift kann kompakte Information tragen, ersetzt aber nicht das Kürzen überladener Texte.
Brush-Namen bleiben Beobachtungen, keine pauschal freigegebene Pflicht; ein möglicher kurzer emotionaler Akzent erfordert gesonderte Schrift-/Gestaltungsprüfung, nie für Mengen, Bedingungen oder lange Absätze.
**Projektvorschlag (Status 3, 12.12.2026):** In Social- und Flyergrafiken ist ein kurzer Brush-Akzent in LT Kai (1–5 Wörter, Markenfarbe) als zweite Stimme unter oder in der Headline vorgesehen, dazu höchstens eine kurze Marker-Notiz (Frage, CTA, Band) in Kalam Bold (OFL 1.1) als freiem Ersatz für das kommerzielle LTC Flash; Kalam schreibt wie das Original gemischt mit echten Kleinbuchstaben (Stand 13.12.2026, zuvor Permanent Marker, das nur Versalformen zeichnet). Höchstens zwei Script-Phrasen je Design; nie für Fakten, Preise, Termine oder Kontakt. Beleg: Brush-/Marker-Zweitstimme durchgehend in [Reinigung S. 3/9/54](https://view.publitas.com/prowin-winter-gmbh/sr_magazin-6-2026-de/page/8-9) und im [Business-Magazin 06/2026](https://prowin-hub.net/files/public/public.php?file=doc/1/de/printmedien/flyer/prowin-business-magazin-06-2026.pdf). Headlines dort in sehr fetter Sofia Sans, Satzschreibweise mit einem Wort in Versalien („Mehr als nur ein JOB!“), Fließtext nahezu schwarz (#231f20).
Eine offizielle Größen-/Gewichtsskala oder universelle pt/px-Werte ist nicht belegt; PDF-Einzelgrößen sind keine solche Skala.
Für jedes Format später headline/body/accent, verfügbare Schnitte und Mindestlesbarkeit separat bemustern; keine Skalierung durch horizontales Stauchen.

## 5. Logo: Original erhalten, Schutzraum respektieren

**CI S. 3/5–9:** Hauptlogo aus Wortzug, „international“ und Bildzeichen als Einheit verwenden.
Das Blumen-Bildzeichen darf laut CI separat als reines Gestaltungselement auftreten; dies erlaubt kein zerlegtes Ersatzlogo.
Schutzraum auf allen Seiten mindestens **x = Höhe der Wortmarkenbuchstaben**, gemäß CI-Abbildung.
Nach Möglichkeit rechts oben platzieren; dies ist eine Präferenz, kein absolutes Positionsgebot.
Website links oben und Magazinlogos unten rechts sind beobachtete Anwendungen, keine neue pauschale Regel.
Originalvorlagen proportional skalieren; weder Schrift-Nachkonstruktion noch generiertes Logo, Umfärbung, Verzerrung, Schatten oder Relief.
Farbige Fassung bevorzugen; dunkle Hintergründe und SW-Druck erfordern die dafür vorgesehenen Originalvarianten.
Reinigung/new wellness schwarz nur bei SW-Druck; weiße/teilnegative Fassungen nur bei Kontrastproblemen auf dunklem Grund gemäß CI.
YOURDAY schwarz nach Kontrastwunsch, weiß nur bei Kontrastproblemen auf dunklem Grund; gelbe Fassung auf hellem/dunklem Grund laut CI möglich.
**25 mm Mindestbreite gilt auf S. 10 für pro nature**, nicht pauschal für jedes proWIN-Logo.
Allgemeine digitale Mindestgröße und weitere formatspezifische Minima bleiben offen; erkennbare Darstellung praktisch prüfen.
Sonderfassungen und weitere Anwendungen mit proWIN abstimmen; CI nennt für SW-Originale `agentur@prowin.net`.
Quelle: [CI S. 3–10](https://prowin.net/files/prowin-data/downloads/texte/proWIN-Corporate-Guideline-de.pdf#page=3).

**Projektentscheidung (Status 5):** Nach Nutzervorgabe sind mindestens die Originalinhalte aus CI-Handbuch und Pressekit als Materialbasis im Projekt vorgesehen. Dies ist eine projektseitige Nutzungsannahme, kein von uns verifizierter Rechtevertrag oder eine rechtliche Freigabe durch proWIN.
Eine unabhängige Prüfung von Lizenz und Weitergabe wurde nicht vorgenommen. Das Pressekit ist redaktionell kontextualisiert; die Annahme erstreckt sich nicht automatisch auf sämtliche Website-, Katalog- oder Stockbilder oder auf Fontprogramme. Originalmaterialien separat beziehen; interne Quellenkontaktbögen sind dadurch keine Produktionsassets
([Pressekit](https://prowin.net/de/unternehmen/pressebereich/pressekit), [Impressum, rechtliche Hinweise §3](https://prowin.net/de/impressum)).

## 6. Visuelle Grammatik: ein Nutzen, eine Bühne, klare Inseln

**Beobachtung:** Große Menschen-/Anwendungsmotive schaffen Nähe; prominente echte Produkte oder Setgruppen machen das Angebot konkret.
Cover überlagern Fotos mit großen klaren Versalien und Brush-Akzenten; Innenseiten wechseln Foto, Erklärung und Angebotsfläche.
Text liegt in wenigen erkennbaren Inseln statt in einem gleichförmigen Kartenraster; Weißraum trennt Gruppen.
Packshots dürfen visuell groß sein, sind aber keine Maßstabsreferenz; Setbestandteile müssen dennoch eindeutig zusammengehören.
Preis ist bei Angeboten deutlich gewichtet; Varianten, Mengen, Grundpreise und Bedingungen stehen nachgeordnet, nicht unsichtbar.
Pfeile, runde Badges oder Puzzleflächen erklären Auswahl/Upgrade; nicht jedes Motiv braucht alle drei.
Beratungsweg ist als eigener Serviceblock belegbar, aber nicht auf jeder Kataloginnenseite vorhanden.
Belege: [Reinigung S. 8–9](https://view.publitas.com/prowin-winter-gmbh/sr_magazin-6-2026-de/page/8-9), [Wellness S. 4–5](https://view.publitas.com/new-wellness/2026_05_nw_magazin_6_de_at_be_lu_de/page/4-5), [Weihnachten S. 16](https://prowin-hub.net/files/public/public.php?file=doc/1/de/printmedien/flyer/shopping-phasen/weihnachtsshopping2026.pdf#page=16).

| Beobachtete Variante                 | Konkrete Gestaltung                                                                                                                                                                       | Nicht daraus ableiten                                         |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Reinigung, Bad S. 8–9                | Helles Bad, Person, großes Produktset, blaue Nutzen-/Puzzleflächen, Pfeile                                                                                                                | Alle Reinigungsseiten müssen Puzzle/Blau tragen               |
| new wellness, HAIR S. 4–5            | Beauty-/Haaranwendung, Taupe/Grün, Tipps, große Flasche in der Hand                                                                                                                       | Taupe ist verbindliche Spartenfarbe                           |
| YOURDAY S. 5/12                      | Korall/Violett/Gelb, Serifentitel, Mensch/Beutel/Zutaten, QR-/Code-Brücke                                                                                                                 | Serifentitel/Claims sind frei auf andere Produkte übertragbar |
| I-DROP S. 1                          | Dunkle technische Bühne, türkiser Lichtschein, großes System, weiße Infotafel                                                                                                             | Jede Produktwerbung muss Menschen enthalten                   |
| Weihnachten S. 1/3/6/14              | Wohnliche Geschenk-/Backszenen, Bordeaux/Grün/Gold, teils rote Preise                                                                                                                     | Rote Preise und Sterne sind ganzjährige Pflicht               |
| Testwochen, historisch               | Türkis/Pink/Orange, Prozentstern, Megafon, dichtes Set                                                                                                                                    | Rabattstern oder „50 %“ sind dauerhafte Markenmerkmale        |
| Recruiting, Business-Magazin 06/2026 | Gelb/Nahschwarz, große Ziffer auf Gelbfläche, gelbe Nutzenbalken, Schrägband mit Marker-CTA, Klebezettel, lachende Frauen am Tisch (als KI-Darstellung gekennzeichnet), Logo unten rechts | Erfundene Verdienstzahlen oder Provisionssätze übernehmen     |

Direktquellen für die letzten vier Varianten: [YOURDAY S. 5](https://prowin-hub.net/files/public/public.php?file=doc/1/de/printmedien/flyer/yourday.pdf#page=5), [I-DROP](https://prowin-hub.net/files/public/public.php?file=doc/1/de/printmedien/flyer/iDROP.pdf), [Weihnachten](https://prowin-hub.net/files/public/public.php?file=doc/1/de/printmedien/flyer/shopping-phasen/weihnachtsshopping2026.pdf), [Testwochen](https://prowin-hub.net/files/public/public.php?file=doc/1/de/printmedien/flyer/prowin-testwochen-2026.pdf).
Testwochen: offizieller Hub und Firmenabsender im Motiv sind belegt, ein aktueller prowin.net-Rücklink wurde in der Ursprungserhebung jedoch nicht gefunden; die Herkunftskette ist damit schwächer belegt als bei den drei anderen Flyern.

## 7. Bildsprache für spätere Magnific-Briefings

**Projektvorschlag, keine API-Implementierung:** Neue neutrale Hintergründe und Alltagsszenen separat von Originalpackshots erstellen.
Helle Küche/Bad, ruhige Beauty-Umgebung oder neutrale technische Bühne passend zur Produktwelt; Motiv mit Platz für Text komponieren.
Keine Texte, Logos, Wasserzeichen, erfundenen Produktverpackungen oder nachgebauten Etiketten generieren.
Freigegebene Originalpackshots anschließend getrennt einsetzen; Proportionen, Farbe und Beschriftung unverändert lassen.
Beispielbriefing: „Helle gepflegte Küche, weiches Tageslicht, freie Arbeitsfläche und ruhige linke Textzone; keine Produkte, kein Text, keine Logos, keine Wasserzeichen.“
Keine fiktive Person als echte Kundin/Beraterin oder synthetische Anwendung als belegten Produkterfolg darstellen.
Stock-/Personenrechte für konkrete Motive prüfen; vorhandene KI-/Foto-Belege sind nicht automatisch frei nutzbar. Bei KI-unterstützten Designs den Projekt-Pflichthinweis „Mit Unterstützung von KI erstellt“ gemäß Abschnitt 9 sichtbar und im endgültigen Export lesbar als `body` setzen, auch bei KI-generiertem Hintergrund.
Die Magazine nennen eigene Aufnahmen, Adobe Stock und KI-Anteile; reale Anmutung beweist keine dokumentarische Fotografie
([Reinigung S. 56](https://view.publitas.com/prowin-winter-gmbh/sr_magazin-6-2026-de/page/56), [Wellness S. 52](https://view.publitas.com/new-wellness/2026_05_nw_magazin_6_de_at_be_lu_de/page/52)).

## 8. Namen und Schreibweisen aktuell halten

| Schreibweise                                                      | Quellen-/Verwendungshinweis                                                         |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| proWIN international / proWIN Winter GmbH                         | Marke / Unternehmen nicht verwechseln; Logo bleibt Originalgrafik                   |
| Symbiontische Reinigung / new wellness / YOURDAY                  | Aktuell beobachtete Benennungen; YOURDAY auch in new-wellness-Produktgruppe geführt |
| ALLESKÖNNER; BACKOFEN- & GRILLREINIGER                            | Exakte Namen aus aktueller Reinigungs-Bereichsliste                                 |
| I-DROP; AIRBOWL touch; PURE AIR ZERO PLUS; win-i touch            | Groß-/Kleinschreibung erhalten                                                      |
| ALOE VERA Gel; Time Vitamin C Fluid; SOMESHINE Face Fluid SPF 50+ | Exakte Namen aus aktueller new-wellness-Liste                                       |
| YOURDAY Female Circle Confidence!                                 | Produktname mit Ausrufezeichen erhalten                                             |

Quellen: [Reinigung](https://prowin.net/de/produkte/area/symbiontische-reinigung), [new wellness](https://prowin.net/de/produkte/area/new-wellness), [Startseite](https://prowin.net/de).
Keine automatischen ®/™-Zusätze oder erfundenen Produktvarianten; Name und Packshot müssen dieselbe bestätigte Fassung betreffen.
„natural wellness“ nicht als aktuellen Namen fortschreiben; Datum einer formellen Umbenennung ist hier nicht belegt.
best friends nicht als unveränderte dritte Vollsortimentswelt zeigen: offizielle Mitteilung beschreibt 2026 die Sortimentsanpassung
([Mitteilung](https://prowin.net/de/prowin-best-friends)). Historische Materialien als historisch kennzeichnen, nicht mit aktuellem Sortiment mischen.

## 9. Disclaimer, Claims und Preise gehören zum Inhalt

**Projektentscheidung (Status 5):** Vorläufiger zusätzlich verlangter allgemeiner Projekt-Pflichthinweis bei KI-unterstützt erstellten Designs ist exakt: **Mit Unterstützung von KI erstellt**
In allen Formaten sichtbar und im endgültigen Export lesbar als Rolle `body` setzen, nicht nur im Chat oder Alttext; keinen neuen Enumwert einführen. Dies ist eine Nutzervorgabe, keine als gesetzlich oder von proWIN vorgeschrieben behauptete Formel.
Keine weitere allgemeine Beraterinnen-Disclaimerformel automatisch hinzufügen. R4.2 nennt „Unabhängige/r proWIN Berater/in“ nur als zu prüfendes Beispiel, nicht als aktiven Default. Sachlichen Absenderkontakt erhalten.
Der KI-Hinweis ersetzt weder Angebotsbedingungen, Preise noch produktbezogene Pflichtangaben und behauptet keine rechtliche Vollständigkeit.
Website-Haftungsausschluss nicht ungeprüft als universellen Werbefooter übernehmen.
Gesundheits-/Umwelt-/Zertifikatsclaims nur aus der jeweils aktuellen bestätigten Produktquelle mit zugehörigen Verweisen verwenden.
AIRBOWL-/ECOCERT-Fußnoten nicht auf andere Produkte übertragen; keine neue „klinisch bewiesen“-/Heilungs-/Nachhaltigkeitsbehauptung erfinden.
Bei Angeboten Gesamt-/Grundpreis soweit erforderlich, Mengen, Varianten, Gültigkeit und preisentscheidende Voraussetzungen zusammenhalten.
„Mix it“ bezeichnet beobachtet Auswahl, nicht automatisch Rabatt; Sternchen müssen auf unmittelbar auffindbare Bedingungen führen.
Historische Testwochen vom 15.06.–13.07.2026 und technisch 2025 datierter I-DROP-Flyer belegen Gestaltung, keine heutigen Preise.
Auch sichtbare aktuelle Katalogzeiträume ersetzen keine Bestätigung des konkreten Angebots vor Veröffentlichung.
Claimkontext: [AIRBOWL](https://prowin.net/de/airbowl-touch), [I-DROP](https://prowin.net/de/i-drop); Angebotsbedingung: [Weihnachten S. 14](https://prowin-hub.net/files/public/public.php?file=doc/1/de/printmedien/flyer/shopping-phasen/weihnachtsshopping2026.pdf#page=14).

## 10. Vier Layout-Rezepturen und Pflicht-Rollen

**Die Rezepturen sind Projektentwürfe (Status 3), keine nachgewiesenen offiziellen Social-Templates; der KI-Pflichthinweis ist Projektentscheidung (Status 5).**
Nur vorhandene Rollen verwenden: `headline`, `body`, `image`, `cta`, `logo`, `contact`, `date`, `decor`.
Preis, Produktdetails, KI-Pflichthinweis, sonstige erforderliche Pflichtangaben und Bedingungen gehören zur Rolle `body`; keine neuen Attributwerte einführen.
Bei KI-Unterstützung ist `body` mit dem exakten Hinweis „Mit Unterstützung von KI erstellt“ in allen vier Rezepturen Pflicht, sichtbar und im endgültigen Export lesbar.

| Rezeptur                      | Komposition                                                                                                               | Pflicht-Rollen im Projektentwurf                      | Bedingte / optionale Rollen                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Social quadratisch / hochkant | Kurze Nutzenheadline oben; reales Produkt/Set groß; ein Nutzen- oder Preisblock; CTA und Beratung ruhig abschließen       | `headline`, `body`, `image`, `cta`, `logo`, `contact` | `date` bei Frist/Termin; `decor` optional                                                                        |
| Story                         | Hochkant neu setzen; Anlass oben, Produkt zentral, ein Hauptvorteil; CTA/Kontakt darunter; nicht ganzen Flyer verkleinern | `headline`, `image`, `cta`, `logo`, `contact`         | `body` bei KI-Unterstützung/Erklärung/Preis/Claim/Bedingungen Pflicht; `date` bei Frist/Termin; `decor` optional |
| Querformat / Einladung        | Anlass und freundliches Motiv nebeneinander; Termin/Zugang im eigenen Block; Zusageweg und Beratung klar unten            | `headline`, `body`, `image`, `cta`, `logo`, `contact` | `date` bei Einladung Pflicht, bei zeitlosem Querformat bedingt; `decor` optional                                 |
| Angebot                       | Set/Mengen benennen; Produkte gruppieren; aktueller Gesamtpreis groß; Bedingungen direkt zuordnen; Beratung als Abschluss | `headline`, `body`, `image`, `cta`, `logo`, `contact` | `date` bei befristetem Angebot Pflicht; `decor` optional                                                         |

Für alleinstehende Beraterinnen-Grafiken ist `contact` hier Pflichtvorschlag; einzelne offizielle Kataloginnenseiten sind kein Gegenbeispiel.
Mehrere Storykarten dürfen Details verteilen, aber preisentscheidende Einschränkungen nicht von der Preisbehauptung abtrennen.
Safe Zones je Zielplattform/Export später prüfen; keine ungeprüften Pixelnormen als CI festschreiben.
Lesbarkeit im tatsächlichen Ausgabeformat prüfen; Bedingungen nicht als mikroskopische Restfläche behandeln.
Technische Sperren, Pflichtfeldvalidierung und Attributdetails sind Folgearbeit, keine hier implementierte Runtime-Logik.
Schemaanschluss: [Umsetzung §8.1/§9.1](docs/prowin/doop-fork-umsetzung.md), [Referenz R4.2](docs/prowin/bezugsdokumente-referenz.md).

## 11. Do / Don't für den ersten Entwurf

| Do                                                                                                                     | Don't                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Ein Hauptnutzen, sichtbares Produkt, klare Beratungsbrücke                                                             | Logo, Rabattstern und fünf gleich große Headlines gegeneinander setzen                                             |
| Produktwelt und Saison bewusst wählen                                                                                  | YOURDAY-Serife, Bad-Puzzle und Weihnachtsschweif wahllos mischen                                                   |
| Originalpackshot und Originalmarke getrennt vom Hintergrund halten                                                     | Verpackung, Logo oder Gütesiegel generieren/nachzeichnen                                                           |
| Bedingungen und Grundpreise im Endformat lesbar halten                                                                 | Historischen Preis oder „50 %“ aus einem Beleg als aktuellen Inhalt kopieren                                       |
| Übernommene CI-Hexwerte digital priorisieren, abweichende Befunde dokumentieren                                        | RGB still in einen angeblich korrekten CI-Hexwert umschreiben oder Logos umfärben                                  |
| „Mit Unterstützung von KI erstellt“ bei KI-Unterstützung sichtbar und exportlesbar als `body` setzen; Kontakt erhalten | Hinweis nur im Chat/Alttext führen oder eine weitere allgemeine Beraterinnen-Disclaimerformel automatisch ergänzen |

## 12. Quellenregister, Analysebelege und Freigabeübergabe

| Kürzel       | Quelle / maßgebliche Seiten                                                                                                                                                            | Einordnung                                                |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| CI           | [Pressekit](https://prowin.net/de/unternehmen/pressebereich/pressekit) → [Guide v2.8](https://prowin.net/files/prowin-data/downloads/texte/proWIN-Corporate-Guideline-de.pdf), S. 2–14 | Veröffentlichte CI Juli 2026; Werte teils widersprüchlich |
| SR           | [Reinigungsmagazin](https://view.publitas.com/prowin-winter-gmbh/sr_magazin-6-2026-de/page/1), S. 1/8/9, Impressum 56                                                                  | Titelzeitraum 01.07.–31.12.2026                           |
| NW           | [new-wellness-Magazin](https://view.publitas.com/new-wellness/2026_05_nw_magazin_6_de_at_be_lu_de/page/1), S. 1/4/5, Impressum 52                                                      | Titelzeitraum 01.10.2026–31.03.2027                       |
| Aktionen     | [Offizieller Einstieg](https://prowin.net/de/unsere-produkte/aktionen) → oben verlinkte Weihnachts-/YOURDAY-PDFs                                                                       | Visuelle Seiten und Methoden in Anzeigen-Notiz            |
| Sondermotive | Oben verlinkte Testwochen-/I-DROP-PDFs und I-DROP-Landingpage                                                                                                                          | Historische/zeitlich unbestätigte Angebotsinhalte         |

Interne Detailnotizen: [Website/Markenregeln](research_notes/proWIN%20Design%20aus%20Werbemitteln/website%20und%20markenregeln.md), [Kataloge/Broschüren](research_notes/proWIN%20Design%20aus%20Werbemitteln/kataloge%20und%20broschueren.md), [Werbung/Aktionen](research_notes/proWIN%20Design%20aus%20Werbemitteln/werbung%20und%20aktionsmotive.md).
Selbst betrachtete kleine Belege: [Reinigung](research_notes/proWIN%20Design%20aus%20Werbemitteln/assets/miranda-priestly-reinigung-kontaktbogen.jpg), [Wellness](research_notes/proWIN%20Design%20aus%20Werbemitteln/assets/miranda-priestly-wellness-kontaktbogen.jpg), [YOURDAY](research_notes/proWIN%20Design%20aus%20Werbemitteln/assets/don-draper-yourday-kontaktbogen.jpg), [I-DROP](research_notes/proWIN%20Design%20aus%20Werbemitteln/assets/don-draper-idrop.jpg).
Weitere Belege: [Weihnachten](research_notes/proWIN%20Design%20aus%20Werbemitteln/assets/don-draper-weihnachten2026-kontaktbogen.jpg), [Testwochen](research_notes/proWIN%20Design%20aus%20Werbemitteln/assets/don-draper-testwochen2026.jpg), [Website](research_notes/proWIN%20Design%20aus%20Werbemitteln/assets/Dana-Scully-website-startseite-2026-10-26.jpg), [CI S. 8](research_notes/proWIN%20Design%20aus%20Werbemitteln/assets/Dana-Scully-CI-v2.8-Seite-8.png).
**Diese Bilder sind interne Analysebelege, keine Produktionsassets; ihre Veröffentlichung/Weitergabe ist nicht freigegeben.**
**Nutzerentscheidungsstand 26.10.2026:** CI-Hexwerte und Token-Namen sind Projektreferenz; CI-Typografie/Gestaltungsbasis ist übernommen; mindestens CI-/Pressekit-Originalinhalte sind als Materialbasis vorgesehen; der zusätzliche allgemeine Hinweis lautet „Mit Unterstützung von KI erstellt“. Diese vier Entscheidungen benötigen keine erneute externe Farbfreigabe als Projektblockade.
Folgearbeit: templatespezifische semantische Zuordnungen und Export-Typografie bemustern, Schriften/Dateien/Lizenzen in TASK-25 beschaffen, Originalassets separat beziehen und konkrete Nutzungs-/Personenrechte sowie aktuelle Claims/Angebote prüfen. Runtime-Tokens, Fontbereitstellung, Pflichtfeld-/Exportprüfung einschließlich KI-Hinweis und Magnific-Integration sind nicht implementiert. Die Agent-Einspeisung erfolgt seit TASK-24 wie oben beschrieben; sie ersetzt keine technische Brand- oder Exportvalidierung.
**TASK-23 ist nach ausdrücklicher Nutzerbestätigung am 26.10.2026 für den dokumentierten Projektstand abgeschlossen.** Logo-Nutzung und Pflicht-Disclaimer sind auf Basis der Nutzerentscheidungen projektseitig festgelegt; eine unabhängige Rechteprüfung wurde nicht vorgenommen. Die oben benannte technische Folgearbeit ist nicht Teil dieser Abnahme.

# Audit Playwright/Electron — Pneuma Sofer

**Data:** 27 noiembrie 2026  
**Versiune verificată în repository:** `1.4.3`  
**Branch analizat:** `fix/issue-113-renderer-crashes`  
**Commit de bază:** `e68f6ed`  
**Tipul auditului:** traversare funcțională și structurală a GUI-ului Electron, cu rezultate inițială → acțiune → rezultat verificat, capturi și loguri atunci când runnerul le-a produs.

## 1. Verdict executiv

Auditul nu este complet pentru întreaga aplicație. Smoke/E2E standard a trecut, dar full-app a executat doar domeniile `program`, `project`, `editor`, `planning` și `documents`; domeniile `media`, `services` și `lifecycle` nu au fost finalizate. Prin urmare, nu este corect să se afirme că aplicația este fără probleme sau că au fost confirmate 150 de defecte.

Rezultatele full-app disponibile însumează **1.571 cazuri**, dintre care **1.296 pass** și **275 fail**. Aceste 275 eșecuri nu reprezintă 275 de defecte distincte: multe sunt repetări parametrice ale aceleiași cauze, iar o parte sunt timeout-uri în cascadă după închiderea ferestrei principale sau după pierderea stării fixture-ului. Defectele din tabelul de mai jos sunt grupate pe cauză și suprafață, nu numărate artificial.

Există totuși defecte primare reale, cu dovadă în rezultatul GUI sau în contractul codului: exporturi fără eveniment de download, panouri și setări care nu persistă, diff/snapshot incomplet, rute AI indisponibile, lifecycle incorect al ferestrelor secundare, operații Compile care nu produc rezultatul așteptat, precum și defecte în Research/AI privind persistența și raportarea erorilor.

## 2. Metodologie și limite

Auditul a folosit Playwright `_electron`, harnessul `tests/e2e/full-app-harness.cjs`, runnerul `tests/e2e/full-app-runner.cjs`, fixture-uri sintetice și testele AI existente. Pentru fiecare caz valid s-a urmărit, unde runnerul a reușit să continue:

1. condiția inițială;
2. deschiderea meniului, submeniului, ferestrei sau panoului;
3. acțiunea utilizatorului;
4. efectul observabil în UI, pe disc sau în descărcare;
5. redeschiderea/reîncărcarea și verificarea persistenței.

Nu au fost introduse corpusuri personale sau texte private. Fixture-urile sunt sintetice.

Limitări constatate:

- runnerul `program` a eșuat la primul caz prin `page.reload: net::ERR_FILE_NOT_FOUND`;
- după anumite cazuri care închid fereastra principală, harnessul nu relansează automat aplicația, iar cazurile următoare sunt eșecuri secundare;
- `dialog.dismiss` poate fi apelat când nu există un dialog JavaScript activ, ceea ce oprește harnessul;
- domeniile `media`, `services` și `lifecycle` nu au rezultate complete în artefactele disponibile;
- testele AI existente folosesc în mare parte mock/demo sau Ollama fixture, nu un furnizor extern real și nu validează toate contractele providerilor reali;
- rezultatele de timeout nu sunt echivalente cu un defect de produs până la reproducere izolată.

## 3. Rezultate exacte disponibile

| Domeniu | Cazuri | Pass | Fail | Observație |
|---|---:|---:|---:|---|
| `program` | 1 | 0 | 1 | Eșec la reload cu `ERR_FILE_NOT_FOUND`; execuția s-a oprit practic aici |
| `project` | 612 | 515 | 97 | Include Inspector, AI settings, snapshots, ferestre și istoric |
| `editor` | 73 | 65 | 8 | Highlight, aliniere și spațiere |
| `planning` | 608 | 462 | 146 | Corkboard, Outline, Quick Search, navigare; multe cazuri afectate de cascadă |
| `documents` | 277 | 254 | 23 | Compile, formate, PDF preview și opțiuni |
| **Total disponibil** | **1.571** | **1.296** | **275** | Nu este audit complet al aplicației |

## 4. Diferența dintre smoke și auditul deep

Smoke/E2E standard a trecut pentru creare proiect, editare/salvare, compilare DOCX/PDF/EPUB/HTML/RTF/ODT/MD/MMD/TXT/Fountain/FDX/TEX, import, Scrivener roundtrip, backup/restore, meniuri native, shortcut-uri, AI/MCP de bază, șabloane și tutorial.

Acest rezultat confirmă că traseele principale funcționează în fixture-ul smoke. Nu confirmă însă nivelurile 2–4 ale dialogurilor, persistența fiecărui control, descărcările reale, lifecycle-ul ferestrelor secundare, fallback-urile AI sau diferența dintre răspuns afișat și date scrise efectiv pe disc.

Vitest a raportat 2.122 teste trecute, 4 omise și 17 erori de worker; două fișiere au eșuat, cu timeout-uri în `compileT28Dialog.test.js`, `serviceApply.test.js`, `appearanceP5.test.js`, `uiProjectReplacements.test.js` și `editorWhitespace.test.js`. Acest rezultat trebuie raportat separat de smoke și de defectele GUI.

## 5. Defecte primare confirmate sau reproduse izolat

| ID | Prioritate | Suprafață | Dovadă / simptom | Cauză probabilă și remediere | Regresie necesară |
|---|---|---|---|---|---|
| GUI-001 | P1 | Program/reload | `field-set-reopenLastProject-0`: `page.reload: net::ERR_FILE_NOT_FOUND` | Loader-ul sau URL-ul rendererului nu este stabil la reload; verificare root-cause în bootstrap/Vite/Electron și test de relaunch cu aceeași cale | Playwright: reload, închidere/redeschidere și proiect existent |
| GUI-002 | P1 | Exporturi | Mai multe cazuri de export labels/status/metadate fără eveniment `download` | Handlerul poate scrie fișierul prin dialog/path fără descărcare browser sau testul așteaptă evenimentul greșit; contractul trebuie unificat | Verificare fișier creat, extensie, conținut și path, nu numai `waitForEvent('download')` |
| GUI-003 | P1 | Inspector | Starea secțiunilor Inspector nu persistă după redeschidere | Salvare UI state incompletă sau chei diferite între renderer și store | Modificare → închidere → redeschidere → aceeași secțiune și aceeași valoare |
| GUI-004 | P1 | Inspector | Target, custom fields, informații și note nu reflectă mereu valoarea selectată | Race între selecția Binder, flush editor și încărcarea Inspectorului; trebuie sincronizat pe document ID și versiune | Selectare document A/B rapidă, verificare valori și revenire |
| GUI-005 | P1 | AI project settings | `Native route unavailable AI > Setări AI proiect…` | Comanda este în registru/UI, dar ruta nativă nu este înregistrată sau nu ajunge la handler | Clic din AI panel și din meniul nativ, salvare și redeschidere |
| GUI-006 | P1 | Snapshot/diff | Pane gol nu dezactivează corect ștergere/rollback; diff-ul nu afișează simultan versiunea eliminată și adăugată | Modelul de snapshot/diff și renderizarea listelor nu păstrează perechi coerente | Snapshot → modificare → diff → rollback, verificare text și butoane |
| GUI-007 | P1 | Snapshot manager | Căutarea/clear-search, ștergerea în masă și navigarea tastatură nu produc lista/ștergerea așteptată | Filtrarea și selecția managerului nu au aceeași sursă de adevăr | Selectare multiplă, delete, reload, ArrowDown/End |
| GUI-008 | P1 | Ferestre secundare | Cazuri `team` și `aiProjectSettings` au închis fereastra principală sau au lăsat lifecycle invalid | Handlerul de close/backdrop/escape confundă fereastra secundară cu aplicația principală | Fiecare mod de închidere în proces Electron separat |
| GUI-009 | P1 | Compile outputs | Markdown, MultiMarkdown și Fountain nu conțin textul așteptat; presetul nu compilează fixture-ul | Adaptoarele de output sau selecția compile nu folosesc aceeași sursă de documente | Compile fiecare format și verificare bytes/conținut |
| GUI-010 | P1 | PDF preview | Preview-ul PDF nu are URL/instanță separată conform contractului | Preview-ul reutilizează sau montează greșit dialogul/URL-ul | Compile PDF → preview → save/close → editor utilizabil |
| GUI-011 | P2 | Compile opțiuni | TOC depth, widow/orphan, keyword, collection și metadata nu pot fi exercitate sau nu produc efectul așteptat | Selectori fragili plus posibilă lipsă de aplicare în compile config; trebuie separat harness-ul de produs | Test izolat per control, cu config citit din output |
| GUI-012 | P2 | Compile dialog | Selector strict-mode găsește 7 inputuri în loc de unul | Testul nu identifică semantic controlul; este defect de testabilitate, nu automat defect de produs | Locator după role/label unic și verificare de rezultat |
| GUI-013 | P2 | Editor | Culorile highlight, alinierea dreapta și spațierea nu ating rezultatul verificat | Comanda formatării sau flush-ul editorului nu propagă atributul/HTML-ul în model | Aplicare, citire HTML, salvare, reload |
| GUI-014 | P1 | Planning | Corkboard spacing/coloane/deschidere și drag-and-drop au eșecuri primare; multe cazuri ulterioare sunt cascade | Starea Corkboard și Binder nu este izolată între cazuri; pentru drag trebuie verificată și persistența ordinii | Domeniu relansat pe segmente mici, un caz per proces |
| GUI-015 | P1 | Planning | Quick Search, Go To, Timeline/Relations/Pacing, split panes, lock-uri și copyholder au eșecuri mixte | Unele sunt defecte reale, altele timeout după Corkboard; necesită rerulare izolată | Runner segmentat, relansare Electron per grup |
| GUI-016 | P1 | Harness | `dialog.dismiss` poate fi executat fără dialog și oprește runnerul | Harnessul presupune existența unui dialog; trebuie verificat `page.once`/state înainte de dismiss | Test de dialog cu și fără prompt activ |

## 6. AI/Research — defecte confirmate prin traseul codului și contract

### AI-001 — Eroarea la încărcarea istoricului Research este înghițită

**Prioritate:** P1.  
**Fișier:** `src/components/ResearchPanel.jsx`, efectul de la liniile 109–127.  
**Dovadă:** `api.ragChats(dir).catch(() => {})` lasă panoul în starea inițială fără mesaj, retry sau indicație că istoricul nu a putut fi încărcat. Utilizatorul nu poate distinge „nu există conversații” de „fișierul/IPC-ul a eșuat”.  
**Remediere:** capturarea erorii în `setError`, mesaj localizat, buton Retry și păstrarea unei stări `historyUnavailable`; log tehnic sanitizat în diagnosticul aplicației.  
**Regresie:** mock IPC care respinge `ragChats`; UI trebuie să arate eroarea, Retry și să nu pretindă că lista este goală.

### AI-002 — Ștergerea conversației actualizează UI înainte de confirmarea persistenței

**Prioritate:** P1.  
**Fișier:** `ResearchPanel.jsx`, `removeChat`, liniile 230–235.  
**Dovadă:** `api.ragChatDelete(...).catch(() => {})` ignoră eșecul, apoi `setChats` elimină conversația și `setChatId(null)` rulează indiferent de rezultatul disk/IPC. UI poate afirma implicit că ștergerea a reușit, deși `research-chats.json` nu s-a schimbat.  
**Remediere:** așteptare strictă, actualizare optimistă numai cu rollback sau actualizare după răspuns `true`; în caz de eșec, mesaj vizibil și reîncărcare din disc.  
**Regresie:** reject la `ragChatDelete`, conversația trebuie să rămână vizibilă și să apară eroare.

### AI-003 — Fallback-ul `ragAsk` nu persistă conversația

**Prioritate:** P1.  
**Fișiere:** `ResearchPanel.jsx`, liniile 177–185; `electron/preload.cjs`; `electron/ragHandlers.cjs`.  
**Dovadă:** când `api.ragChat` lipsește, se apelează `ragAsk`, iar rendererul construiește un obiect cu `id: local-${Date.now()}` și îl pune numai în `setChats`. Nu există `ragChatCreate`/`ragChatSave` în această ramură. Calea `ragChat` scrie însă prin `researchChat.addTurn` și `saveChats` în `research-chats.json`.  
**Efect:** același flux UI „întrebare → răspuns” are contracte diferite: una dintre căi persistă, cealaltă poate pierde răspunsul la închiderea panoului/proiectului.  
**Remediere:** fallback-ul trebuie să folosească un handler comun de persistare sau să fie tratat explicit ca mod fără istoric, cu avertisment UI; preferabil contract comun `ragChat`/`ragAsk` care returnează un chat persistent.  
**Regresie:** rulează aceeași întrebare cu fiecare backend, închide/redeschide proiectul și verifică istoricul identic.

### AI-004 — Erorile localStorage pentru scope și modul de inserare sunt ignorate

**Prioritate:** P2.  
**Fișier:** `ResearchPanel.jsx`, `lsGet`/`lsSet`, liniile 10–24 și folosirile de la 90–93, 357–360.  
**Dovadă:** la excepție, `lsGet` revine la default, iar `lsSet` nu face nimic. Nu există mesaj sau indicație că preferința nu poate fi salvată.  
**Remediere:** wrapper care returnează succes/eșec, avertisment non-blocking și fallback în memoria sesiunii.  
**Regresie:** localStorage read-only/quota exceeded; UI trebuie să explice și să păstreze comportamentul determinist.

### AI-005 — Evenimentele de audit AI pot eșua fără feedback

**Prioritate:** P2.  
**Fișier:** `AiPanel.jsx`, apelurile `api.aiAudit(...).catch(() => {})` de la accept/reject.  
**Dovadă:** aplicarea sau respingerea poate reuși, dar registrul de audit poate eșua fără mesaj; utilizatorul nu știe că trasabilitatea a fost pierdută.  
**Remediere:** operația de audit trebuie să aibă contract explicit: fie blocare înainte de aplicare, fie stare „aplicat, audit nesalvat” cu retry și diagnostic.  
**Regresie:** reject IPC la audit, verifică mesaj și retry fără duplicarea aplicării.

### AI-006 — Salvarea răspunsului ca notă și inserarea sunt două destinații corecte, dar trebuie verificate end-to-end

Implementarea `onSaveNote` din `App.jsx` face `flush()` și `addResearchDocs([{ title, html }], 'Notes')`, deci intenția este corectă: răspunsul se salvează în Research/Notes, nu în manuscris. `onInsert` folosește editorul activ și este separat. Totuși, raportul final trebuie să păstreze un test Electron care verifică efectiv fișierul/notă după redeschidere, deoarece un toast pozitiv singur nu demonstrează persistența.

Regresia necesară este: întrebare → răspuns cu surse → „Salvează ca notă” → verificare folder Research/Notes și conținut → închidere/redeschidere → notă încă prezentă; separat: „Inserează în document” → verificare numai în manuscrisul activ.

## 7. AI/Research — ce verifică testele actuale și ce nu verifică

`tests/e2e/ai-workspace.e2e.cjs` verifică deschiderea ferestrei, dock/undock, scope pe capitol, eticheta tipului de carte și persistarea modului docked. `tests/e2e/browser/ai-assistant.cjs` verifică un AI simulat, diff/Accept, undo, cancel, insert, synopsis și Ctrl+Enter.

Acestea sunt utile, dar nu demonstrează încă:

- persistența reală a răspunsului Research în ambele căi `ragChat` și `ragAsk`;
- ștergere persistentă cu eșec de disk/IPC;
- salvarea notelor în Research după redeschidere;
- diferența strictă dintre inserarea în manuscris și salvarea în Research;
- exportul raportului/constatărilor/surselor ca artefact persistent;
- provider extern real, timeout real și eroare vizibilă;
- comportamentul cu țintă stale după demontarea documentului;
- auditul AI salvat când `aiAudit` eșuează;
- faptul că fereastra AI rămâne independentă de Inspector în toate rutele de deschidere.

## 8. Cauze primare versus cascade de harness

Nu trebuie numărate drept defecte distincte toate timeout-urile de după un crash sau după pierderea fixture-ului. Exemple de cascade observate:

- după închiderea ferestrei principale, cazurile următoare raportează `Main test window closed`;
- după pierderea Binderului sau a proiectului activ, mai multe cazuri planning nu mai pot selecta `doc-a`;
- după o problemă de dialog, locatorii următori așteaptă controale într-o fereastră care nu mai există;
- în documents, mai multe teste folosesc același dialog și raportează timeout pentru controale care nu au fost atinse din cauza unui caz anterior.

Pentru confirmare, fiecare grup trebuie relansat într-un proces Electron nou sau cu `H.fixture` complet și cu delimitare clară a stării.

## 9. Ordinea recomandată de remediere

1. Stabilizează lifecycle-ul ferestrelor și reload-ul (`GUI-001`, `GUI-008`, `GUI-016`), pentru ca restul auditului să nu producă cascade.
2. Repară contractul Research persistent (`AI-001`, `AI-002`, `AI-003`) și adaugă regresia Electron reală.
3. Repară rutele AI project settings și verifică independența AI/Inspector (`GUI-005`).
4. Repară snapshot/diff/manager și persistarea Inspector (`GUI-003`, `GUI-004`, `GUI-006`, `GUI-007`).
5. Reia Compile și exporturile în segmente izolate, verificând fișierele produse, nu doar evenimentele Playwright (`GUI-002`, `GUI-009`–`GUI-012`).
6. Reia editor/planning cu procese curate și separă defectele de produs de timeout-urile harnessului.
7. Rulează domeniile încă neacoperite: media, services, lifecycle.
8. Abia după aceste etape se poate afirma un număr final de defecte confirmate. Obiectivul de 150 rămâne o țintă de investigare, nu un număr care trebuie completat artificial.

## 10. Artefacte

- Rezultate full-app: `.qa/full-app/**/results.json`
- Log complet runner: `C:\Users\Ionut\AppData\Local\Temp\manus-session-runtime-3295682044\terminal-output-536788499.txt`
- Test AI workspace: `tests/e2e/ai-workspace.e2e.cjs`
- Test AI browser: `tests/e2e/browser/ai-assistant.cjs`
- Panou AI: `src/components/AiPanel.jsx`
- Panou Research: `src/components/ResearchPanel.jsx`
- Persistență conversații: `lib/researchChat.cjs`, `electron/ragHandlers.cjs`

### Verificare nouă AI/Research — 27 noiembrie 2026

Testul dedicat `tests/e2e/ai-research-persistence.e2e.cjs` a rulat Electron real și a verificat pe disc `research-chats.json`, salvarea ca notă, inserarea cu footnote și ștergerea conversației. Rezultatul este **4/5 trecute**:

- `research.ask.button`: pass — răspunsul, citările și conversația au fost persistate în `research-chats.json`;
- `research.turn.note`: pass — nota a fost creată în Research, iar manuscrisul nu s-a modificat;
- `research.turn.insert-footnotes`: pass — inserarea a modificat separat manuscrisul și a păstrat preferința de citare;
- `research.turn.delete`: pass — ștergerea a fost confirmată în fișierul persistent și în UI;
- `research.persistence.reopen`: **fail reproductibil** — după închiderea și redeschiderea proiectului, fișierul conversației există și conține răspunsul, dar panoul Research nu devine vizibil prin comanda UI/meniul nativ testat. Captura `0003-failure-research_persistence_reopen.png` arată editorul și Inspectorul, fără panoul Research.

Acesta este un defect primar de workflow, nu un timeout în cascadă: răspunsul este scris pe disc înainte de închidere, proiectul se redeschide, documentul este vizibil și neschimbat, dar suprafața Research nu poate fi redeschisă pentru a afișa conversația. Cazul rămâne fail până la remedierea lifecycle-ului `showResearch`/comenzii `research` după redeschiderea proiectului.

Artefacte: `.qa/full-app/services/results.json`, `.qa/full-app/services/screens/0003-failure-research_persistence_reopen.png`, `tests/e2e/ai-research-persistence.e2e.cjs`.

Artefactele `.qa/full-app` pot conține profile temporare și fixture-uri de test; nu se includ în release și nu se confundă cu datele utilizatorului.

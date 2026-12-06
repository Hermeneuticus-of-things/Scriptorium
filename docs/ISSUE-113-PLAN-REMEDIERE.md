# Plan de remediere pentru issue #113 — blocări și erori în renderer

**Repository:** Hermeneuticus-of-things/Scriptorium  
**Issue:** [#113](https://github.com/Hermeneuticus-of-things/Scriptorium/issues/113)  
**Branch de lucru:** `fix/issue-113-renderer-crashes`  
**Versiune de referință:** `v1.4.3`  
**Data:** 26 noiembrie 2026

## 1. Ce este confirmat și ce nu este confirmat

Raportul original menționează două erori:

- `Cannot read properties of undefined (reading 'preventDefault')`;
- `h is not a function`.

Este indicată o secvență care trece prin `checkUpdates`, `pageFull`, `linguisticFocus`, `aiProjectSettings`, `mcpConnect` și `iedit`, pe Windows/Electron 45, versiunea 1.4.2. Raportul folosește stack-uri din bundle minificat și nu conține încă un caz minimal cu starea proiectului, fereastra activă și pașii exacți. Prin urmare, #113 **nu este declarat rezolvat** până când aceeași familie de erori nu este reprodusă sau infirmată controlat pe buildul curent și nu există un test de regresie.

## 2. Ipoteze de cauză-rădăcină, separate

### H1 — eveniment lipsă sau shadowing de variabilă

Un handler global, ProseMirror sau React ar putea fi apelat fără obiectul de eveniment, ori ar putea folosi o variabilă `event` din alt scope în locul parametrului primit. Zonele de verificat sunt:

- `beforeunload` și handler-ele globale de tastatură din `src/App.jsx`;
- `handleKeyDown` din extensiile editorului din `src/editor/writing.js`;
- meniurile contextuale și dialogurile care cheamă `preventDefault()`;
- callback-uri invocate direct din registrul de comenzi, fără un eveniment React.

**Confirmare H1:** stack mapat către un handler concret, test care îl invocă prin suprafața reală și verificare că event-ul provine din browser/React, nu dintr-un apel direct cu `undefined`.

### H2 — callback de comandă lipsă sau înlocuit după rerender

Registrul central construiește comenzi pentru meniul nativ, meniul din aplicație, toolbar și context-menu. După deschiderea/închiderea AI sau MCP, o comandă poate rămâne cu `run`/`action` nevalid ori cu o referință dintr-un render anterior.

**Confirmare H2:** capturarea ID-ului comenzii, a suprafeței și a tipului callback-ului înainte de invocare; reproducere după închiderea ferestrei secundare; aserțiune că fiecare comandă vizibilă are callback funcție și că aceeași comandă este disponibilă numai când capabilitatea există.

### H3 — componentă demontată care păstrează listeneri sau operații async

Dialogurile AI/MCP și componentele editoriale pot lăsa listeneri globali, promise-uri sau stream-uri active după închidere. Un callback întârziat poate ajunge într-o componentă demontată sau într-un API preload deja indisponibil.

**Confirmare H3:** log de mount/unmount și cleanup, număr de listeneri înainte/după 20 de cicluri open/close, anularea explicită a operațiilor în curs și lipsa erorilor după demontare.

### H4 — contract preload/API incomplet sau ordine de inițializare

`window.api` este disponibil diferit în browser/demo și în Electron. MCP și unele comenzi AI sunt filtrate condiționat. O comandă poate fi afișată înainte ca API-ul să fie inițializat sau poate fi reținută după ce fereastra/API-ul nu mai este disponibil.

**Confirmare H4:** matrice Electron vs browser, API prezent/absent, MCP configurat/neconfigurat, deschidere repetată și verificarea contractului de preload înainte de afișarea/invocarea comenzii.

## 3. Reproducere controlată

Se vor folosi două proiecte fictive generate în director temporar, fără corpusul Karma, texte private, chei sau date personale:

1. proiect mic de control, cu trei documente;
2. proiect sintetic mare, generat determinist, cu aceleași forme de arbore și HTML, dar fără conținut privat.

Fiecare rulare va porni de la aplicația închisă și va păstra artefacte într-un director temporar. Se vor executa separat și apoi în secvență:

1. deschidere proiect;
2. `checkUpdates` și închiderea rezultatului;
3. `pageFull` și revenire la modul anterior;
4. `linguisticFocus` și ieșire cu Escape;
5. deschiderea/închiderea setărilor proiectului AI;
6. deschiderea/închiderea setărilor aplicației AI;
7. `mcpConnect` cu MCP indisponibil și apoi cu API disponibil;
8. `iedit` pe o selecție și anularea rezultatului;
9. repetarea secvenței după schimbarea documentului activ;
10. 20 de cicluri de deschidere/închidere pentru AI și MCP;
11. salvare și închidere proiect după fiecare variantă.

Pentru fiecare caz se înregistrează: condiția inițială, comanda exactă, rezultatul vizibil, `pageerror`, `console.error`, `unhandledrejection`, erorile capturate prin `reportProblem`, ultimele comenzi și starea ferestrei. Un clic este considerat trecut numai dacă are efect verificabil, nu doar dacă meniul se deschide.

## 4. Instrumentare obligatorie înainte de fix

Instrumentarea trebuie să fie temporară sau neutră pentru produs și să nu includă text de manuscris:

- ID comandă, suprafață (`toolbar`, `menu`, `context`, `native`, `shortcut`), moment și stare `hidden/disabled`;
- tipul și existența callback-ului (`typeof run/action`), fără serializarea funcției;
- identificatorul dialogului și perechi `mount/unmount`;
- inițializare, disponibilitate și cleanup pentru API-urile preload relevante;
- `window.onerror` și `unhandledrejection`, cu stack și ultimile comenzi deja suportate de `reportProblem`;
- un marker de început/sfârșit pentru fiecare operație async și anulare;
- numărul de listeneri/stream-uri active în test, unde platforma permite măsurarea.

Datele de diagnostic trebuie sanitizate. Nu se copiază proiecte personale, cartea Karma, corpusuri private sau chei în repository ori în artefactele publicate.

## 5. Criterii de decizie

- Dacă H1 se confirmă, se corectează sursa handlerului și se adaugă test direct plus E2E; nu se ascunde excepția cu un `try/catch` general.
- Dacă H2 se confirmă, registrul de comenzi devine sursa unică pentru callback și disponibilitate; comenzile fără callback valid nu se afișează și nu pot fi invocate.
- Dacă H3 se confirmă, fiecare effect/stream/promise primește cleanup și anulare; rezultatul întârziat nu mai modifică starea unei componente demontate.
- Dacă H4 se confirmă, se formalizează contractul preload și gating-ul pentru comenzi, cu teste pentru API absent, parțial și complet.
- Dacă nu se confirmă niciuna, se păstrează artefactele, se map-ează stack-ul sursă și se deschide o ipoteză nouă înainte de modificare.

## 6. Teste de regresie

Testul minim obligatoriu va rula pe Electron, nu doar într-un mock DOM, și va verifica:

- secvența raportată cu proiect mic;
- comanda vizibilă are efect real și nu produce `pageerror`, `console.error` sau `unhandledrejection`;
- închiderea AI/MCP nu lasă callback-uri active;
- comanda este filtrată corect când API-ul lipsește;
- `preventDefault()` este executat numai pe evenimentul primit de handler;
- aceeași secvență repetată de cel puțin 20 de ori nu produce crash, blocare sau creștere necontrolată a listenerilor;
- aplicația rămâne utilizabilă după revenirea din fiecare fereastră secundară.

Testele Vitest vor acoperi contractele pure ale registrului/handlerelor. Testul Playwright Electron va acoperi efectul observabil și erorile rendererului. Niciun test nu va numi #113 rezolvat dacă verifică numai deschiderea unei ferestre.

## 7. Criterii de acceptare

1. Cauza este documentată cu un stack sursă și un caz reproducibil sau cu dovadă controlată că ipoteza a fost infirmată.
2. Există un test de regresie Electron pentru secvența relevantă și testele trec repetat.
3. Nu există erori renderer în secvența completă și în repetarea de 20 de cicluri.
4. Comenzile AI/MCP sunt afișate numai când API-ul lor există și au callback valid.
5. Cleanup-ul dialogurilor și operațiilor async este verificat la demontare.
6. Nu există guard general care înghite erori și nu există fix aplicat doar pentru a face testul verde.
7. `git diff --check`, testele Vitest relevante și E2E Electron trec.
8. Issue-ul #113 rămâne deschis până la verificarea pe buildul rezultat; merge-ul și închiderea issue-ului sunt pași separați.

## 8. Ordinea commiturilor

- **Commit 1:** planul, instrumentarea/test harness minim și contractul de reproducere; fără a pretinde că bugul este rezolvat.
- **Commit 2:** fixul cauzei confirmate și testul de regresie asociat.
- **Commit 3:** hardening pentru cleanup/API și acoperirea secvențelor vecine, numai dacă testele demonstrează necesitatea.
- **Commit 4:** documentarea rezultatului și actualizarea changelogului, fără date de test private.

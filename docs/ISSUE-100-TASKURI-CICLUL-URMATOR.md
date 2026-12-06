# Issue #100 — taskuri executabile pentru următorul ciclu

**Issue sursă:** [#100](https://github.com/Hermeneuticus-of-things/Scriptorium/issues/100)  
**Obiectiv:** spargerea roadmapului într-un set de taskuri independente, verificabile și prioritizabile.  
**Regulă:** niciun task nu se închide pe baza existenței codului; fiecare are rezultat observabil și test asociat.

## T100.1 — Reproducere și hardening pentru crashurile rendererului (#113)

**Prioritate:** P0  
**Dependențe:** niciuna.  
**Livrabil:** planul și branchul `fix/issue-113-renderer-crashes`, apoi fixul cauzei confirmate.  
**Verificare:** test Electron pentru secvența `checkUpdates → pageFull → linguisticFocus → aiProjectSettings → mcpConnect → iedit`, cu captură `pageerror`, `console.error` și `unhandledrejection`.  
**Acceptare:** cauză documentată, regresie repetabilă, fără declararea #113 rezolvat înainte de verificare.

## T100.2 — Matrice QA controlată și trasabilă

**Prioritate:** P1  
**Dependențe:** T100.1 pentru contractul de captură a erorilor.  
**Livrabil:** matrice versionată pe suprafețe, stări, viewport-uri și rezultate, cu cazuri care conțin precondiție → acțiune → rezultat → artefact.  
**Domeniu minim:** editor, Binder, Corkboard, Outline, dialoguri nivel 2–3, meniuri/submeniuri, context-menu, import/export/backup/compile, AI și MCP.  
**Acceptare:** fiecare caz are un ID stabil, nu folosește corpus privat și indică explicit limitele neexecutate.

## T100.3 — Suite E2E Electron în CI pentru fluxurile critice

**Prioritate:** P1  
**Dependențe:** T100.1 și T100.2.  
**Livrabil:** joburi CI separate pentru codex/comenzi, AI, formatare document, dialoguri ergonomice, import/export și operații lungi.  
**Acceptare:** runnerul pornește singur orice server demo necesar sau migrează testul pe Electron; artefactele includ loguri și capturi; un renderer error produce eșec de job.

## T100.4 — Contract unificat pentru salvarea setărilor

**Prioritate:** P1  
**Dependențe:** T100.2.  
**Livrabil:** convenție unică pentru `Save`, `Apply`, `Cancel`, dirty state, persistență și redeschidere în setările aplicației, proiectului și subferestrelor.  
**Acceptare:** pentru fiecare dialog editabil există fluxul modificare → salvare/aplicare → închidere → redeschidere → valoare păstrată; anularea nu persistă schimbarea; operațiile de salvare nu blochează UI-ul.

## T100.5 — Profilare și benchmark pentru cărți mari

**Prioritate:** P1  
**Dependențe:** T100.1, T100.3.  
**Livrabil:** fixture sintetic determinist, benchmark pentru startup, selectare document, flush editor, Binder, salvare, import, export, backup și compile.  
**Acceptare:** raport cu mediană/P95, memorie și spike event-loop; fiecare regresie are prag documentat; nu se folosesc texte Karma sau alte date personale.

## T100.6 — Operații IO pe worker, progres și anulare

**Prioritate:** P1  
**Dependențe:** T100.4 și T100.5.  
**Livrabil:** contract comun pentru import/export/compile/backup cu progres, stadiu, procent, eroare, anulare și cleanup.  
**Acceptare:** operația lungă nu blochează editarea sau mutarea ferestrelor; anularea oprește lucrul și curăță fișierele temporare; reluarea și eșecul lasă proiectul consistent.

## T100.7 — Diff AI pe fragment și Accept/Respinge

**Prioritate:** P1  
**Dependențe:** T100.1 și T100.4.  
**Livrabil:** afișare înainte/după pentru fragmentul selectat, cu Accept, Respinge, snapshot și protecție împotriva țintei devenite stale.  
**Acceptare:** textul nemodificat rămâne identic, modificările sunt localizate, Respinge nu schimbă documentul, Accept creează snapshot și rezultatul persistă după salvare/redeschidere.

## T100.8 — Continue la cursor

**Prioritate:** P1  
**Dependențe:** T100.7.  
**Livrabil:** acțiunea Continue folosește documentul și cursorul/intervalul activ, fără a înlocui accidental alt document după rerender.  
**Acceptare:** test pentru cursor la început, mijloc și sfârșit, document schimbat în timpul răspunsului, anulare și țintă demontată; rezultat clar în UI.

## T100.9 — Chip de context persistent în zona AI

**Prioritate:** P2  
**Dependențe:** T100.7 și T100.8.  
**Livrabil:** indicare persistentă a domeniului real: selecție, document, proiect, surse și model/provider; fără a lega zona AI de Inspector.  
**Acceptare:** chipul se actualizează la schimbarea selecției/documentului, nu revendică surse inexistente și rămâne lizibil în viewport mic și mare.

## T100.10 — Curățarea PR-urilor și branchurilor istorice

**Prioritate:** P2  
**Dependențe:** niciuna tehnic; se face după inventar.  
**Livrabil:** tabel cu branch/PR, proprietar, ultimul commit, conținut, risc și acțiune propusă.  
**Acceptare:** nimic nu este șters fără confirmare; branchurile active sau cu schimbări utile sunt protejate; documentația indică ce a intrat în `main`.

## T100.11 — Formatare la nivel de manuscris și proiect nou (#40)

**Prioritate:** P2  
**Dependențe:** T100.4 și T100.6.  
**Livrabil:** domeniu explicit, preview, snapshot/undo, progres și valori implicite configurabile.  
**Acceptare:** aplicarea poate viza Manuscrisul sau documentele selectate conform opțiunii utilizatorului, păstrează formatările locale când nu se cere suprascriere și trece test pe fixture mare.

## T100.12 — Audit ADL focalizat pe suprafețe reale (#41)

**Prioritate:** P2/P3  
**Dependențe:** T100.2 și T100.4.  
**Livrabil:** audit editor/Binder/AI/Setări pentru focus, tastatură, ARIA, contrast, reduced motion, densitate și acțiuni complete.  
**Acceptare:** fiecare neconformitate are captură, severitate, repro și task separat; nu se înlocuiește implementarea cu o afirmație generală de conformitate.

## Ordinea recomandată

1. T100.1 — stabilitate renderer;
2. T100.2–T100.3 — QA și CI repetabile;
3. T100.4–T100.6 — salvare și operații lungi;
4. T100.5 în paralel cu măsurarea regresiilor de performanță;
5. T100.7–T100.9 — flux AI separat și verificabil;
6. T100.11 — formatarea la nivel de document/manuscris;
7. T100.10 și T100.12 — curățare și guvernanță.

## Definiția comună de „gata”

Un task este gata numai când există implementare, test automat relevant, verificare vizuală/funcțională unde este cazul, rezultat documentat, `git diff --check` curat și nicio includere de date private. Un test care doar deschide o fereastră nu dovedește că funcția este implementată.

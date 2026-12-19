# Revizie editorială în Pneuma Sofer

## Titlul capitolului

Titlul din arbore este sursa pentru document: același titlu se afișează
deasupra editorului și în cuprinsul generat la **Compile**. Anteturile vechi
sunt tratate ca ecou numai când sunt H1 de la începutul documentului și
corespund titlului cunoscut. Subtitlurile distincte, anteturile adnotate și
cuprinsurile scrise de mână rămân conținut. La actualizările din exterior,
editorul păstrează paragraful vizibil fără să schimbe focusul. Când acel
paragraf a fost șters, folosește poziția rămasă cea mai apropiată.

## Ce s-a schimbat

1. Deschide panoul din bara de sus pentru manuscrisul curent.
2. Apasă **Marchează ca citit** pentru a salva un reper al proiectului în
   profilul local. Reperul nu este inclus în carte sau trimis altor persoane.
3. Panoul compară pasajele cu reperul, nu cu ultima apăsare de tastă.
   Documentele noi, dispărute și redenumirile sunt semnalate separat.
4. **Mergi la pasaj** funcționează numai dacă textul are o ancoră univocă.
   Pentru o ștergere, poate afișa explicit un paragraf vecin drept reper.
5. O restaurare necesită confirmare și scrie un singur interval, după
   compararea versiunii așteptate cu textul din editor și de pe disc. Se
   salvează întâi un snapshot. Editările nesalvate, documentele blocate și
   versiunile schimbate opresc restaurarea. Panoul nu restaurează automat
   documente șterse sau titluri modificate.

## Audit la pasaj

Selectează textul în editor, deschide panoul și adaugă observația și, dacă
e cazul, dovada cerută. Marcajul este vizual; observațiile sunt metadate ale
proiectului, nu apar în manuscris sau la export. Din panou poți merge la
pasaj, marca **Corectată** sau **Păstrează formularea**. O editare în alt
paragraf nu pierde decizia. Dacă pasajul se pierde, se schimbă sau se
multiplică cu același context, observația cere reverificare. Pentru a o ancora
din nou, selectează pasajul actual și folosește **Leagă de selecția curentă**.
Decizia veche rămâne în istoricul observației.

**Import local JSONL:** un obiect pe linie cu docId, quote, note și,
opțional, evidence, prefix, suffix, version. ID-ul trebuie să existe,
iar citatul să se poată ancora fără ambiguitate. Dacă este furnizată o
versiune, ea trebuie să corespundă exact hashului SHA-256 al HTML-ului curent.
Forma de schimb dedicată auditului acceptă doc, sentence, questions,
version și o stare explicit deschisă OPEN (o stare contradictorie este
refuzată). Fișierul nu rulează cod, nu transmite date și nu marchează nimic
corectat automat. Rapoartele fără ID/versiune sau într-un alt format necesită
conversie deliberată. Limita importului este 512 KiB / 500 de linii.

Profilul Karma DE_REVIZUIT este acceptat cu identificator CTX, amprenta ancorei, ID-ul documentului, versiunea exacta si o fraza unica; intra ca observatie deschisa.

## Probe locale

- npm run build
- npm test -- tests/documentTitle.test.js tests/readingAnchor.test.js tests/readingChanges.test.js tests/passageAudit.test.js tests/mcp.test.js
- node tests/e2e/canonical-title.e2e.cjs
- node tests/e2e/editorial-review.e2e.cjs

Probele Electron creează un profil și un proiect sintetic separat. Nu
deschid cărțile reale. Dacă distribuția Electron nu este instalată în
checkout, variabila PNEUMA_ELECTRON_BIN indică binarul compatibil.

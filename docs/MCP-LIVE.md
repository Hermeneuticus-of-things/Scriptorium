# Conexiuni MCP în Pneuma Sofer 1.5

## Conectare

1. Deschide o carte de probă și alege **AI → Conexiuni MCP** sau **Setări AI → Conexiuni MCP**. Alege clientul. Accesul este inițial oprit.
2. Alege **Doar citire**, **Propuneri** (implicit la activare) sau **Editare autorizată**. În toate modurile active clientul poate citi textul salvat din Manuscris. Un agent extern poate trimite date furnizorului său. Partajarea selecției și a textului de la cursor, inclusiv modificări nesalvate, se autorizează separat.
3. Pentru Codex folosește **Activează și configurează clientul**. Se salvează o copie a configurației anterioare și se actualizează intrarea `pneuma`. Reconectează clientul sau deschide o sesiune nouă. Nu edita manual cheia.
4. Pentru alt agent compatibil MCP prin stdio alege **MCP · stdio**, atribuie un identificator distinct și copiază JSON-ul privat. Transferă câmpurile `command`, `args` și `env` în configurația locală a clientului. Protejează cheia ca pe o parolă. Șterge conținutul clipboardului după utilizare. Un client exclusiv HTTP sau găzduit la distanță nu poate porni procesul local prin stdio.
5. Apasă **Testează** pentru verificarea legăturii locale cu editorul. Identificatorii de sesiune apar după conectarea clientului. Întreabă agentul „Ce document am deschis?” și, dacă ai permis accesul, „Ce pasaj am selectat?”.
6. La închiderea cărții serverul local oprește accesul. Când redeschizi cartea apasă **Activează** pentru același client. Procesul stdio poate rămâne pornit și încearcă o nouă conexiune la fiecare apel. După mutarea cărții sau schimbarea proiectului refă configurarea. O carte deschisă în altă fereastră are permisiuni proprii.

## Lucrul cu textul

- `get_active_project`, `get_active_document`, `get_editor_state`, `get_unsaved_status`, `list_binder`, `read_document` și `get_document_context` descriu cartea autorizată. Documentul activ este cel din editorul principal. Cuprinsul Live enumeră textele din Manuscris în ordinea de lectură.
- `get_selection` și `get_cursor_context` cer permisiunea suplimentară. `reveal_passage` și `highlight_passage` localizează o apariție unică în documentul curent fără să mute cursorul.
- Trimite la `preview_exact_passage` câmpurile `id`, `expected_sha256` obținut din citire, `old_fragment` și `new_fragment`. Folosește o singură porțiune de text simplu, unică, de maximum 8192 de caractere, fără a traversa marcaje. Trimite identificatorul `proposal` la `apply_exact_passage`. În modul Propuneri decizia îi aparține autorului. În Editare autorizată se scrie direct după reverificare.
- La trimitere, pasajele suprapuse sunt refuzate. Rezervările expiră după cinci minute de la previzualizare. Selectează una sau mai multe propuneri pentru acceptare. Fiecare este verificată și salvată separat. Un lot poate avea rezultate parțiale. Refuzul, expirarea și `cancel_proposal` eliberează pasajul.
- Fiecare modificare creează un snapshot înainte de scriere. Folosește istoricul de snapshoturi pentru restaurare. `proposal_status` deosebește actualizarea unui editor afișat (`visible`) de scrierea pe disc fără confirmare vizuală (`saved`). După o întrerupere verifică revizia și starea înainte de a retrimite. Oprește scrierile Live din panoul de revizuire în orice moment. Scrierile deja finalizate rămân salvate.
- **Deconectează** oprește accesul pentru acel client. Un alt program căruia i-ai dat aceeași cheie folosește aceleași permisiuni. Folosește identificatori distincți. Suspendarea Live nu controlează procese independente care au acces direct la fișiere.

## Audit și diagnostic

În Convenții și terminologie introdu reguli și câte un rând de forma `termen preferat | variantă`. `get_editorial_context` citește regulile salvate explicit. `check_terminology` raportează potriviri literale, sensibile la majuscule, pentru recitire. Folosește `audit_profiles`, `audit_resolve`, `audit_run` și `audit_findings` pentru [Audit Preuma](AUDIT-ADAPTIV.md). Constatările sunt indicii. Interpretarea sensului și verificarea surselor cer recitire.

Diagnosticul arată sesiunile, timpii, erorile și coada locală de citire. Fișierul local `live-events.jsonl` păstrează metadate despre erori și aplicări, fără pasajele cărții. Conexiunile Live folosesc un canal local autentificat. Nu deschid port TCP. Serverul clasic `mcp/server.mjs` lucrează separat cu fișiere. Pentru el precizează întotdeauna `--project` și, pentru consultare, `--read-only`.

## Măsurători pe Windows

Pe un calculator de dezvoltare, Codex App Server a enumerat 21 de instrumente în configurația izolată. Doi clienți SDK separați au folosit aceeași fereastră Electron. Pentru proba de încărcare s-au generat proiecte locale, fiecare cu un document scurt urmat de documente sintetice de aproximativ 1.440 de caractere. Aproximativ 90% dintre documente au avut note.

| Documente | Comandă de deschidere până la afișarea primului text | Citire în lot a tuturor notelor | Interval maxim observat la temporizatorul de 16 ms în timpul lotului |
| ---: | ---: | ---: | ---: |
| 100 | 364 ms | 40 ms | 16,4 ms |
| 1.000 | 401 ms | 374 ms | 16,6 ms |
| 5.000 | 1.068 ms | 1.752 ms | 25,4 ms |

Aceste valori provin din câte o rulare pe configurație, pe fișiere create imediat înainte de test. Duratele includ costul cozii. Nu măsoară latența unui furnizor AI sau a unui disc de rețea și nu garantează timpi identici pe alte proiecte.

## Verificări reproductibile

- [x] Citiri asincrone, prioritate, anulare, reconectare și configurare TOML în `tests/liveMcp.test.js`.
- [x] Două sesiuni MCP, document, selecție, cursor, localizare și terminologie într-un proiect sintetic.
- [x] Revizie, acceptare, refuz, snapshot, respingerea unei suprapuneri și suspendare.
- [x] Protecția modificărilor nesalvate în testul separat cu `PNEUMA_ONLY_LIVE=1`.
- [x] Audit local, profiluri și probe negative în `npm run test:audit`.

Pentru testul integral rulează `npm run test:e2e` cu Playwright disponibil. Pentru testul separat setează variabila de mai sus și rulează `node tests/e2e/file-menu.e2e.cjs` după build. Pentru pachetul Windows și rezultatul instalării automate consultă [fluxul Windows](https://github.com/Hermeneuticus-of-things/Scriptorium/actions/workflows/windows.yml).

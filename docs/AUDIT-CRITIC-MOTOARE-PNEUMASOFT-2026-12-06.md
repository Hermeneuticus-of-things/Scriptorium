# Assessment critic PneumaSoft — motoare, actualizare și arhitectură

Data auditului: 6 decembrie 2026

Audit read-only. Nu s-a modificat codul, nu s-au schimbat setări și nu s-a reinstalat aplicația.

## Verdict

Instalația locală nu este aliniată cu implementarea nouă a actualizatorului D&TED din checkout. PneumaSoft instalat este versiunea **1.4.4**, dar `resources/app/lib/dtedUpdate.cjs` folosește încă fluxul vechi bazat pe GitHub Releases API și instalează în `%LOCALAPPDATA%\Programs\D&TED – Dictare și transcriere în limba română\<versiune>`. Nu conține contractul nou cu manifestul fix `https://raw.githubusercontent.com/Hermeneuticus-of-things/dted/main/versiuni.json`, folderul `...\Dictare&Transcriere Română\program\`, backup-ul `program.backup-<timestamp>` și actualizarea atomică a manifestului.

Motorul D&TED instalat funcționează și răspunde la handshake-ul protocolului 1, dar versiunea locală declarată este inconsistentă cu manifestul oficial live: local este `0.6.20`, iar manifestul oficial citit la audit declară `0.6.16`. În plus, folderul `program` al noului contract nu conține arhiva executabilă folosită de aplicație; executabilul real este în vechiul folder `Programs\D&TED – ...`. Așadar, nu există dovadă că PneumaSoft instalat a fost actualizat prin fluxul nou sau că `0.6.20` este verificabil prin manifestul oficial curent.

Integrarea DeepL este funcțională la nivel de endpoint de bază, dar este în urmă față de API-ul actual. Nu trimite `model_type`, nu citește `model_type_used`, nu folosește `/v3/languages`, glossaries, style rules sau trace IDs și nu are retry/backoff pentru 429 și 5xx.

Integrarea Google folosește API-ul Basic v2 sau endpointul public neoficial `translate.googleapis.com/...client=gtx`. Nu folosește modelul Google Cloud modern `general/translation-llm`, documentat de Google ca modelul lor cu cea mai înaltă calitate disponibilă prin Cloud Translation. Fallback-ul `gtx` nu are SLA și nu trebuie tratat ca motor de producție.

## Dovezi locale

- Aplicația instalată: `C:\Users\Ionut\AppData\Local\Programs\Pneuma Sofer`.
- Versiunea din `resources/app/package.json`: `1.4.4`.
- Manifest local D&TED: `%LOCALAPPDATA%\Dictare&Transcriere Română\versiuni.json`:
  - program: `0.6.20`;
  - model: `whisper-turbo-ro-en-ct2`.
- Manifest oficial live citit la audit:
  - program: `0.6.16`;
  - model: `whisper-turbo-ro-en-ct2`;
  - dimensiune arhivă: `1558080` bytes;
  - SHA-256: `bb6b64a41eed37d29fa41ddd35c699d113dec3246e67c65a3d115a394f165f4f`.
- Executabilul D&TED real găsit: `%LOCALAPPDATA%\Programs\D&TED – Dictare și transcriere în limba română\DTED.exe`.
- Handshake real executat read-only:
  `{"ev": "gata", "protocol": 1}`.
- Model local găsit în `_internal\model`: `whisper-turbo-ro-en-ct2`.
- Executabilul real are aproximativ 49,497,160 bytes, dar nu este arhiva `program.zip` din manifest; nu poate fi validat direct prin SHA-256-ul arhivei fără arhiva originală.

## Probleme critice

### P0 — versiunea instalată nu conține updaterul D&TED nou

Codul instalat caută D&TED în `%LOCALAPPDATA%\Programs` și folosește `checkLatestDted` / `installDted`, cu Releases API. Nu folosește `checkFixedManifest` / `installFixedManifest`. Asta înseamnă că fixul verificat în checkout nu a ajuns în instalația de pe laptop.

Consecința este gravă: utilizatorul poate vedea o versiune locală în `versiuni.json`, dar aplicația poate porni alt executabil, din alt folder, cu altă versiune și fără validarea manifestului fix.

Remediere obligatorie: un singur resolver de motor, o singură cale canonicală și un singur manifest canonical. La pornire, aplicația trebuie să raporteze explicit calea executabilului, versiunea manifestului, SHA-256-ul arhivei instalate dacă există și rezultatul handshake-ului.

### P0 — manifest local înaintea manifestului oficial

Local `0.6.20` este mai nou decât manifestul oficial live `0.6.16`. Acest lucru poate fi legitim numai dacă provine dintr-o sursă oficială verificabilă, dar în starea actuală nu există această dovadă. Actualizatorul instalat nici măcar nu citește manifestul fix.

Remediere obligatorie: nu se acceptă manifest local avansat fără dovada instalării: URL, SHA-256 al arhivei, dimensiune, timestamp, semnătură sau jurnal verificabil. Dacă manifestul local este înaintea sursei oficiale, UI-ul trebuie să arate `versiune locală neverificată`, nu `actualizat`.

### P1 — DeepL nu folosește obiectivul de calitate

Codul trimite doar `text`, `target_lang`, `source_lang` și `preserve_formatting`. Documentația DeepL actuală oferă `model_type` cu valorile `latency_optimized` și `quality_optimized`; pentru o aplicație de carte, modul implicit ar trebui să fie explicit `quality_optimized`, nu alegerea implicită de latență.

Lipsesc și:

- citirea câmpului `model_type_used`;
- afișarea modelului efectiv folosit;
- `/v3/languages` pentru liste și capabilități dinamice;
- verificarea suportului pentru glossary, style rules și tag handling;
- retry cu backoff pentru 429 și 5xx;
- logging al `X-Trace-ID` pentru diagnostic;
- segmentare/batching pentru texte lungi peste limita de 30.000 de caractere.

### P1 — Google Translate nu folosește TLLM

Codul folosește `language/translate/v2` și, fără cheie, endpointul neoficial `client=gtx`. Nu există suport pentru `model: .../models/general/translation-llm`, nici pentru API-ul v3 Advanced, regiune, proiect sau identificarea modelului din răspuns.

Pentru traduceri literare, fallback-ul public neoficial este o decizie arhitecturală slabă: nu are contract stabil, SLA, control de cost, observabilitate sau garanție de compatibilitate.

Remediere: Google Cloud Translation v3 cu model selectabil și explicit. `general/translation-llm` trebuie activat doar pentru utilizatorii cu proiect și credentiale Cloud valide; fallback-ul fără cheie trebuie dezactivat implicit și marcat experimental.

### P1 — hardcodarea limbilor și lipsa contractului de capabilități

DeepL are `DEEPL_TARGET = { en: 'EN-GB', pt: 'PT-PT' }`, iar restul codurilor sunt transformate simplu în uppercase. Aceasta nu este suficientă pentru variante regionale și pentru evoluția API-ului. Listele și opțiunile trebuie obținute din API și cache-uite, nu deduse local.

### P1 — operațiile lungi sunt tratate ca selecții mici

Limita de 30.000 de caractere este aplicată direct și utilizatorului i se cere să selecteze un fragment mai scurt. Pentru o aplicație de carte, aceasta rupe fluxul natural de lucru. Trebuie introdusă o coadă de joburi pentru documente, segmentare la limite semantice, progres, anulare, reluare și raport de segmente eșuate.

### P2 — starea serviciilor este ambiguă în UI

În captura AI, modelul `DeepSeek · deepseek-flash` apare `inactiv`, dar butoanele de operații AI rămân vizibile și utilizabile. UI-ul nu separă suficient de clar:

- serviciu configurat;
- serviciu autentificat;
- serviciu disponibil;
- serviciu activ pentru operația curentă;
- operație locală fără AI.

În captura Compilează, fereastra „Atribuie așezări...” este suprapusă peste un dialog deja dens, în timp ce manuscrisul are aproximativ 192.624 de cuvinte. Fluxul este funcțional, dar greu de urmărit și riscant pentru operații costisitoare. Fereastra trebuie să aibă un singur context dominant, un rezumat al operației, progres, anulare, estimare și confirmare înainte de scriere/export.

### P2 — separarea dintre „motor” și „furnizor” este insuficientă

UI-ul tratează DeepL, Google, D&TED și AI ca servicii configurabile, dar nu expune un contract comun de capabilități. Utilizatorul nu poate vedea clar dacă un serviciu suportă local/offline, streaming, documente, glossary, context, model de calitate, cost și limită.

## Recomandare de arhitectură

1. Introduceți un `EngineRegistry` unic pentru D&TED, DeepL și Google, cu identitate, versiune, capabilități, endpoint, autentificare, limită, cost și sănătate.
2. Introduceți un `EngineResolver` unic. Nicio componentă UI sau handler nu trebuie să caute executabile ori endpointuri separat.
3. Pentru D&TED, folosiți exclusiv manifestul fix și folderul canonical `Dictare&Transcriere Română\program`.
4. Păstrați istoricul instalației: versiune, manifest, SHA-256, dimensiune, cale, handshake, backup și motivul rollbackului.
5. Pentru DeepL, folosiți `quality_optimized` pentru traducere literară, iar `latency_optimized` doar ca opțiune explicită.
6. Pentru Google, migrați la Cloud Translation v3 și permiteți `general/translation-llm` ca opțiune explicită, cu afișarea modelului efectiv.
7. Adăugați retry/backoff, timeouts, circuit breaker și trace IDs pentru toate serviciile externe.
8. Înlocuiți limita brută de selecție cu joburi de traducere pe document, progres, anulare și reluare.
9. Faceți testul de conexiune identic cu motorul real: aceeași cale, același endpoint, aceleași credențiale și aceeași regiune/model.
10. Blocați release-ul până când instalația de pe laptop și payloadul din checkout au același hash al fișierelor D&TED updater și aceleași teste de contract.

## Surse oficiale

- [Manifestul oficial D&TED](https://raw.githubusercontent.com/Hermeneuticus-of-things/dted/main/versiuni.json)
- [DeepL — Understanding model types](https://developers.deepl.com/docs/translate/understanding-model-types)
- [DeepL — Languages API](https://developers.deepl.com/docs/languages/using-the-languages-api)
- [Google Cloud Translation — Translation LLM](https://docs.cloud.google.com/translate/docs/translation-llm)
- [Google Cloud Translation — release notes](https://docs.cloud.google.com/translate/docs/release-notes)

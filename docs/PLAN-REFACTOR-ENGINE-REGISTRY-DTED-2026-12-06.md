# Plan de refactorizare: EngineRegistry și folderul canonical D&TED

Data: 6 decembrie 2026

Scopul este ca PneumaSoft să aibă un singur mod de a descoperi, valida, porni, actualiza și raporta motoarele externe. D&TED este primul motor migrat complet la acest contract. DeepL și Google Translate intră în același registru, dar rămân motoare remote și nu folosesc folder local.

Planul nu include commit, push, release sau instalare automată. Implementarea trebuie făcută etapizat, cu teste după fiecare etapă.

## 0. Reguli de siguranță și invariabile

Înainte de cod, se fixează următoarele invariabile:

1. Rendererul nu pornește procese și nu citește chei.
2. Un motor are un singur ID stabil, o singură stare și un singur resolver.
3. D&TED activ este întotdeauna o instalație verificată prin manifest, structură de pachet și handshake protocol 1.
4. Nicio versiune nouă nu devine activă înainte de verificarea completă.
5. O instalare eșuată păstrează executabilul vechi și manifestul vechi.
6. Calea canonicală D&TED este:
   `%LOCALAPPDATA%\Dictare&Transcriere Română\program\`.
7. Folderul vechi `%LOCALAPPDATA%\Programs\D&TED – Dictare și transcriere în limba română\` este doar sursă de migrare, nu destinație nouă.
8. Manifestul oficial este numai:
   `https://raw.githubusercontent.com/Hermeneuticus-of-things/dted/main/versiuni.json`.

## 1. Inventarierea contractelor existente

Se documentează înainte de refactor toate punctele care descoperă sau folosesc motoare:

- `lib/dted.cjs`;
- `lib/dtedUpdate.cjs`;
- `electron/dtedHandlers.cjs`;
- `lib/translate.cjs`;
- `lib/services.cjs` și `lib/serviceTest.cjs`;
- `electron/preload.cjs`;
- setările persistente și UI-ul ServicesPanel;
- schedulerul de actualizări;
- testele D&TED, servicii, updater și E2E.

Se creează o hartă a apelurilor: `UI → IPC → handler → registry/resolver → motor`. Orice acces direct la `process.env`, `spawn`, endpointuri sau settings din afara stratului de engine devine candidat pentru eliminare.

**Criteriu de ieșire:** există o listă completă a tuturor căilor de pornire, verificare și actualizare; nu se începe mutarea fișierelor înainte de această listă.

## 2. Definirea contractului EngineRegistry

Se adaugă un modul de domeniu, de exemplu `lib/engineRegistry.cjs`, fără logică UI.

Fiecare engine expune metadate stabile:

```js
{
  id: 'dted',
  kind: 'local-process',
  label: 'D&TED',
  capabilities: ['dictation', 'transcription', 'offline', 'streaming'],
  version: null,
  state: 'unknown',
  source: null,
  health: null
}
```

Pentru motoare remote:

```js
{
  id: 'deepl',
  kind: 'remote-api',
  capabilities: ['translation', 'quality-model-selection', 'glossary'],
  endpointFamily: 'deepl-v2'
}
```

Contractul trebuie să separe clar:

- `discover()` — găsește motorul;
- `inspect()` — citește versiunea și capabilitățile;
- `healthCheck()` — verifică disponibilitatea;
- `start()` / `stop()` — numai pentru motoare locale;
- `translate()` / `transcribe()` / `dictate()` — operația efectivă;
- `update()` — numai pentru motoare actualizabile;
- `diagnostics()` — returnează dovezi, nu doar un boolean.

Niciun engine nu trebuie să returneze doar `true/false`. Rezultatul trebuie să includă motivul, sursa, versiunea și timpul verificării.

## 3. Definirea modelului de stare

Se standardizează stările:

- `missing` — motorul nu a fost găsit;
- `discovered` — motorul există, dar nu este verificat;
- `validating`;
- `ready` — verificat și disponibil;
- `running` — proces local activ;
- `degraded` — funcționează, dar are limitări;
- `stale` — există, dar este sub versiunea manifestului;
- `unverified` — versiune locală fără proveniență verificabilă;
- `broken` — instalare invalidă;
- `updating`;
- `rollback` — ultima actualizare a eșuat și a fost restaurată.

UI-ul nu va mai afișa „activ/inactiv” ca singur indicator. Va afișa starea, versiunea, calea, ultima verificare și motivul.

## 4. Implementarea resolverului canonical D&TED

Se adaugă un singur modul, de exemplu `lib/dtedPaths.cjs`, care definește:

```text
root = %LOCALAPPDATA%\Dictare&Transcriere Română
program = root\program
manifest = root\versiuni.json
backups = root\program.backup-<timestamp>
```

Modulul trebuie să ofere numai funcții pure sau controlate:

- `getDtedRoot(env)`;
- `getDtedProgramDir(env)`;
- `getDtedManifestPath(env)`;
- `getDtedBackupPath(now)`;
- `getLegacyDtedDirs(env)`;
- `resolveDtedExecutable(programDir)`.

Nu se vor mai construi căi D&TED în `dted.cjs`, `dtedHandlers.cjs`, updater sau UI.

## 5. Migrarea instalației vechi

Migrarea se face separat de actualizarea normală.

Ordinea sigură:

1. verifică existența folderului canonical;
2. dacă este valid, îl folosește;
3. dacă lipsește, caută folderul vechi;
4. verifică executabilul vechi prin handshake;
5. citește sau construiește un manifest local numai dacă există dovezi suficiente;
6. copiază/clonează vechea instalație într-un folder temporar;
7. validează structura și handshake-ul din copia temporară;
8. mută copia în folderul canonical;
9. păstrează folderul vechi ca backup de migrare, cu jurnal;
10. actualizează `versiuni.json` numai după succes;
11. setează în settings doar un ID de engine (`dted`), nu o cale arbitrară.

Dacă versiunea veche este mai nouă decât manifestul oficial, nu se declară automat „actualizată”. Se marchează `unverified` și se cere o verificare oficială sau reinstalarea din manifest.

## 6. Refactorizarea `lib/dted.cjs`

`lib/dted.cjs` trebuie să devină doar clientul protocolului D&TED:

- primește un descriptor rezolvat de `EngineRegistry`;
- nu mai caută singur în mai multe foldere;
- nu mai decide prioritatea între instalații;
- pornește numai executable path furnizat de resolver;
- verifică handshake-ul exact `protocol: 1`;
- expune diagnostic cu path, PID, protocol și timestamp;
- oprește procesul cu timeout și cleanup controlat.

Se păstrează compatibilitatea cu testele existente prin injectarea descriptorului și a `spawnFn`.

## 7. Refactorizarea updaterului D&TED

`lib/dtedUpdate.cjs` va avea două operații distincte:

### Verificare

- citește manifestul fix;
- validează versiunea, URL-ul exact, SHA-256 și dimensiunea;
- compară cu manifestul local canonical;
- verifică dacă programul local există și corespunde structurii;
- întoarce `newer`, `stale`, `unverified` sau `ready`.

### Instalare

1. descarcă `program.url` într-un director temporar;
2. verifică dimensiunea și SHA-256;
3. extrage fără zip-slip;
4. verifică `dictare_transcriere_romana/__init__.py`;
5. verifică `DTED.exe --serviciu` și handshake-ul;
6. redenumește programul activ în `program.backup-<timestamp>`;
7. mută staging-ul în `program`;
8. repetă handshake-ul din calea finală;
9. scrie manifestul local atomic;
10. înregistrează jurnalul instalării;
11. șterge backupurile numai printr-o politică explicită de retenție.

La orice eșec: șterge staging-ul, restaurează backupul și manifestul anterior, apoi publică motivul exact în diagnostic.

## 8. Integrarea DeepL și Google în registry

DeepL și Google nu trebuie să primească tratament special în UI. Registry-ul trebuie să descrie capabilitățile lor.

Pentru DeepL:

- endpoint Pro/Free în funcție de cheie;
- `model_type` implicit `quality_optimized` pentru traducere literară;
- `model_type_used` în diagnostic;
- limbi și capabilități din `/v3/languages` cu cache;
- timeout, retry/backoff, `X-Trace-ID`;
- joburi pentru texte mai lungi.

Pentru Google:

- Cloud Translation v3;
- proiect, regiune și credentiale explicite;
- model selectabil, inclusiv `general/translation-llm`;
- modelul efectiv returnat în diagnostic;
- endpointul `gtx` eliminat din fluxul normal sau marcat experimental, dezactivat implicit.

## 9. Unificarea IPC și a UI-ului

IPC-ul trebuie să aibă contracte comune:

- `engine:list`;
- `engine:inspect`;
- `engine:health`;
- `engine:update`;
- `engine:diagnostics`;
- `engine:operation`.

Răspunsul comun trebuie să includă:

```js
{
  id,
  state,
  version,
  source,
  capabilities,
  path,
  lastCheckedAt,
  diagnostic,
  canUse,
  canUpdate
}
```

UI-ul trebuie să dezactiveze operațiile incompatibile cu starea motorului și să distingă:

- configurat;
- autentificat;
- disponibil;
- activ;
- offline;
- neverificat;
- în actualizare;
- rollback.

## 10. Testare pe etape

### Teste unitare

- calculul căilor canonical;
- prioritatea canonical față de legacy;
- validarea manifestului;
- versiune locală înainte/egală/după manifest;
- status `unverified`;
- resolver fără executable;
- handshake protocol 1 și protocol invalid;
- rollback după handshake eșuat;
- rollback după scriere manifest eșuată;
- protecție zip-slip;
- endpoint DeepL Pro/Free;
- `quality_optimized` și `model_type_used`;
- Google v3/TLLM și refuzul fallbackului neoficial implicit.

### Teste contract

Fiecare engine trebuie testat prin aceeași suită:

- discover;
- inspect;
- health;
- operation;
- diagnostic;
- error classification;
- cancellation;
- retry.

### Teste instalație

Pe o mașină curată:

1. fără D&TED;
2. numai instalație legacy;
3. instalație canonical validă;
4. manifest local corupt;
5. program corupt;
6. download cu SHA greșit;
7. handshake invalid;
8. actualizare reușită;
9. rollback;
10. două instanțe PneumaSoft pornite simultan.

## 11. Compatibilitate și rollout

Refactorul se livrează în trei release-uri interne:

### Etapa A — observare

Registry-ul citește motoarele, dar vechiul flux rămâne fallback. Se compară rezultatele vechi și noi în log, fără schimbare de comportament.

### Etapa B — canonical implicit

Instalațiile valide canonical devin prioritare. Migrarea legacy este explicită și reversibilă. Se afișează diagnostic dacă există mai multe instalații.

### Etapa C — eliminarea fluxului vechi

Se elimină Releases API pentru D&TED din runtime, se păstrează numai manifestul fix și se elimină căutarea implicită în folderul legacy. Folderul legacy rămâne doar pentru migrare controlată.

## 12. Criterii de acceptare pentru release

Release-ul nu este acceptat până când toate condițiile sunt adevărate:

- checkout-ul și payloadul instalat conțin același `EngineRegistry`;
- D&TED este găsit într-o singură cale canonicală;
- manifestul local și manifestul oficial sunt comparate explicit;
- o versiune locală neverificabilă nu este afișată ca actualizată;
- actualizarea cu SHA greșit nu schimbă instalația;
- handshake-ul este verificat înainte și după mutarea în folderul final;
- rollback-ul restaurează programul și manifestul;
- nu există cod runtime care folosește direct `checkLatestDted` sau `installDted`;
- DeepL expune modelul efectiv și folosește implicit calitatea cerută;
- Google v3/TLLM are test de contract;
- toate joburile lungi au progres și anulare;
- testele unitare, contract, E2E și testul pe instalație curată trec serializat;
- diagnosticarea arată calea, versiunea, starea, sursa și motivul pentru fiecare engine.

## Ordinea concretă recomandată

1. `dtedPaths.cjs` și testele de cale.
2. `engineRegistry.cjs` cu descriptorii fără schimbarea runtime-ului.
3. resolverul canonical D&TED.
4. teste de migrare legacy → canonical.
5. mutarea `dted.cjs` pe descriptorul resolverului.
6. mutarea updaterului pe manifestul fix.
7. IPC comun de inspect/health/diagnostics.
8. UI de stare și diagnostic.
9. migrarea DeepL la `quality_optimized` și `/v3/languages`.
10. migrarea Google la Cloud Translation v3/TLLM.
11. joburi, progres, anulare și retry.
12. test pe instalație curată.
13. build, instalare controlată, verificare payload versus checkout.
14. abia apoi commit, push și release, printr-o cerere separată.

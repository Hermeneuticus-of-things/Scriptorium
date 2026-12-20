# Pneuma Sofer 1.5.1-rc.1 pentru Windows x64

Verificarea candidatului local pentru versiunea 1.5.1, pornind de la 1.5.0 (6cd8e98).

- [x] Confirmat pe versiunea instalată și pe candidat traseul AI → Conexiuni MCP → Codex → Propuneri. Testul invocă handlerul meniului Electron, înlocuiește doar alegerea folderului cu un proiect sintetic și folosește profiluri temporare Windows și Codex. Codex CLI citește configurația, iar clientul MCP SDK face apelurile stdio. Nu se apelează un model.
- [x] Previzualizare fără scriere, refuz, acceptare, text vizibil, snapshot și revenire prin propunere inversă. O revizie depășită este refuzată. Pe candidat, un document inactiv primește starea saved și cel activ rămâne selectat.
- [x] Suspendarea blochează scrierile. Deconectarea și închiderea proiectului blochează citirea prin vechea sesiune, inclusiv după redeschidere.
- [x] Corectată inițializarea dosarului comun de blocări când Windows nu returnează appData. Se păstrează calea nativă dacă există. Recuperarea folosește doar calea standard Roaming confirmată de profil și APPDATA. În lipsa unei căi sigure aplicația se oprește cu un mesaj.
- [x] Teste unitare și Electron, inclusiv selecție, salvare, desprindere AI, statistici, filtre Lectură, meniuri și conversie .scriv.
- [ ] Blocajul intermitent de pe calculator rămâne fără cauză demonstrată. La următoarea apariție trebuie corelate operațiile de disc și timpul de răspuns al procesului principal cu ora cererilor MCP și a sincronizării. Testul local nu reproduce stocarea la distanță.

## Repetarea verificării

Din rădăcina sursei, cu dependențele instalate și Codex CLI disponibil în PATH, se poate verifica folderul extras fără instalare. Testul creează un proiect nou și nu cere selectarea unei cărți.

```powershell
$env:PNEUMA_TEST_ROOT = (Resolve-Path .qa/rc151/win-unpacked).Path
node tests/e2e/live-native.cjs
$env:PNEUMA_TEST_MISSING_ROAMING = '1'
node tests/e2e/live-native.cjs
Remove-Item Env:PNEUMA_TEST_MISSING_ROAMING
Remove-Item Env:PNEUMA_TEST_ROOT
```

## Măsurători locale

321 de documente și 278 de note sintetice. Durate în milisecunde pentru câte o rulare, cu profil nou. Cache-ul Windows nu a fost golit.

| Versiune | Pornire | Deschidere | Schimbare document | Redeschidere |
|---|---:|---:|---:|---:|
| 1.5.0 | 861 | 332 | 115 | 121 |
| 1.5.1-rc.1 | 928 | 352 | 101 | 136 |

Pe candidat, citirea separată a documentului a durat 3 ms, nota 6 ms, calibrarea Audit Preuma 870 ms și configurarea cu inițializarea MCP 867 ms. Calibrarea a fost cerută separat. Prima lansare cu Roaming absent și teste unitare în paralel a durat 10,57 s. Nu se poate izola cauza acestei diferențe din acea rulare. La repetarea cu Roaming absent, pornirea a durat 783 ms.

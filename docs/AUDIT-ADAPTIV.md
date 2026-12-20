# Audit Preuma 0.2.0

Într-o copie de dezvoltare cu Node, Rust stable și Cargo, rulează `npm ci`, apoi `npm start`. Deschide o carte și intră în Unelte → Statistici → Audit Preuma. La schimbarea proiectului se recalculează profilul. Salvează manuscrisul înainte de analiză.

## Reglaje pe carte

Poți încerca un gen, o limbă și un prag între 5 și 200 de cuvinte. „Analizează manuscrisul salvat” folosește reglajele din dialog pentru o singură rulare. „Salvează pentru carte” le aplică și analizelor următoare. „Resetează profilul” revine la calibrarea automată.

Pe Windows, fișierul local din `%APPDATA%/Pneuma Sofer/audit-preuma` păstrează doar opțiunile explicite, fără textul cărții. Identitatea depinde de calea reală și data creării directorului. O copie sau o mutare la altă adresă pornește cu propriile reglaje. Un client MCP local care folosește același director de configurare citește opțiunile salvate. Valorile din apel au prioritate doar pentru acel apel. Salvarea profilului este disponibilă exclusiv în interfața aplicației.

„Profiluri pe capitole” tratează fiecare element de primul nivel al manuscrisului împreună cu descendenții lui. De la 20 de segmente se folosește profilul local. Sub acest prag se aplică profilul cărții. O alegere explicită a autorului are prioritate în ambele situații. Un proiect organizat în părți va avea profiluri pe părți.

## Agentul integrat

În panoul Asistent, Audit Preuma rulează local pentru proiectul activ. Traseul este AgentAudit.jsx → runAi → ai:run → lib/ai.cjs → lib/auditPreuma.cjs. Agentul apelează audit_run și audit_findings. Electron verifică proprietarul proiectului și folosește o sesiune pe fereastră. Furnizorul de conversație nu primește datele acestui apel. Panoul Asistent respectă condiția existentă de activare AI. Statistici rămâne disponibil fără furnizor. Versiunea curentă folosește o acțiune explicită, fără selecția autonomă de instrumente de către model.

## Contract local

Pentru MCP separat compilează cu `npm run audit:build`. Configurează clientul stdio cu executabilul node și argumentele `mcp/server.mjs --read-only --project "D:\Test\Carte.scribner"` din rădăcina repository-ului. Folosește câte un proces per client și autorizează numai proiectele necesare. Nucleul citește JSON prin stdin și scrie JSON prin stdout. Nu folosește un furnizor AI.

| Instrument | Intrare | Rezultat |
|---|---|---|
| audit_profiles | {} | versiune și praguri inițiale |
| audit_resolve | project, options opțional | profil, indicii, estimare, incertitudine și corecții |
| audit_run | project, options opțional | reportId, count, profile, inventory, probes, coverage |
| audit_findings | project, reportId, offset opțional | findings, next sau null |

project este calea absolută autorizată explicit. Exemplu de options pentru o singură cerere.

```json
{"genre":"fiction","language":"ro","sentenceWords":38}
```

Genurile sunt fiction, expository și general. Limbile sunt ro, en și und. Pragul manual acceptă 5–200. La cel puțin 20 de segmente se face media între pragul genului și dublul medianei lungimilor, rotunjită în sus și limitată la ±8 față de baza genului. Un prag explicit are prioritate. Profilul păstrează estimarea inițială. Încrederea este euristică.

Ultimul raport per proiect rămâne în memoria serverului până la înlocuire sau oprire. Paginile au maximum 25 de indicii. Un raport reprezintă momentul citirii. Repetă analiza după modificări. În modul anonimizat se folosește răspunsul textual mascat al serverului, fără duplicat structurat brut.

## Acoperire și limite

lib/adaptiveAudit.cjs citește arborele draft inclusiv textele excluse de la compilare. Inventarul separă nodurile fără fișier și textele goale. Notele, cercetarea și coșul rămân în afara analizei. audit/src/profile.rs estimează profilul, probes.rs produce indicii. Starea review lasă decizia cititorului. Poziția 0 desemnează deschiderea documentului pentru recitirea titlului. Celelalte poziții numerotează segmentele delimitate prin punct, semne de întrebare, exclamare sau linie nouă. Extrasul are maximum 360 de caractere.

ran descrie măsurarea ritmului. partial indică o sondă limitată, iar not_applicable lipsa unităților eligibile. Reluările compară segmente normalizate de minimum șase cuvinte. Numărul de semnale nu măsoară calitatea. Limitele procesului sunt 60 s și 64 MiB de ieșire. Pentru cărți mari rămâne de introdus procesarea incrementală.

## Verificare și evoluție

Rulează `npm run test:audit`, `npm run test:mcp`, apoi `npm run build` și `node tests/e2e/file-menu.e2e.cjs`. Buildurile de distribuție Windows și testele E2E cer acum Cargo.

1. Evaluează pe corpusuri sintetice etichetate, inclusiv poezie, dialog citat în eseu, abrevieri și cărți multilingve. Măsoară alarmele false pe fiecare criteriu.
2. Evaluează calibrarea pe cărți lungi, delimitarea capitolelor în ierarhii complexe și persistența opțională după mutarea cărții.
3. Pentru aport semantic, promisiunea titlului și sprijinul afirmațiilor, prezintă pasaje comparative și surse verificabile. Păstrează decizia umană și separă orice furnizor opțional de nucleul local.

## Citirea comparațiilor

În plus față de reluările exacte, motorul compară segmente de 6–100 de cuvinte cu cel puțin șase termeni distincți. Păstrează ultimele 48 de segmente eligibile, omițând duplicatele exacte. Arată perechea cea mai apropiată dacă există minimum șase termeni comuni și intersecția reprezintă cel puțin 70% din reuniune. Procentul descrie vocabularul comun. Inversarea persoanelor dintr-o frază poate da 100% cu alt sens. Reformulările cu sinonime pot trece nedetectate.

În `audit_findings`, obiectul opțional `comparison` conține pasajul anterior, sursa, poziția, termenii adăugați și eliminați și un semnal pentru cifre sau anumite negații schimbate. Pentru verificare locală rulează `cargo test --locked --manifest-path audit/Cargo.toml` și `npm run test:audit`.

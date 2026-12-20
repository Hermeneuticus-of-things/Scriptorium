# Salvarea și exportul în Pneuma Sofer 1.5.2

În **Fișier**, folosește **Salvează acum** pentru proiectul curent. Dacă vrei să lucrezi într-o copie independentă, alege **Salvează ca proiect nou și deschide copia**. Pentru o arhivă recuperabilă folosește copia de siguranță.

## Un singur fișier

1. Alege **Fișier → Compilează** și formatul dorit.
2. Apasă **Doar manuscrisul** pentru documentele bifate din Manuscris, fără dosarele suplimentare de început și final, copertă, cuprins automat, pagină de titlu sau note de subsol. Rămân imaginile din text și orice document bifat care face deja parte din Manuscris, inclusiv un glosar aflat acolo.
3. Pentru control individual alege **Aleg dosare și documente**. Extinde dosarul cu săgeata sau caută după titlu, inclusiv în dosare restrânse. Bifa de lângă dosar alege doar elementul respectiv. **Include tot grupul** adaugă și conținutul. Poți combina documente din dosare diferite. Șterge căutarea și activează **Arată doar ce am ales** pentru verificare. Selecția se aplică acestui export, în ordinea proiectului.
4. Alege text cu sau fără note, doar notele de subsol și de final sau doar notele din Inspector. Pentru exportul exclusiv al notelor, documentele fără note sunt omise. Formatul poate genera și titluri de secțiune.
5. **Previzualizare** afișează conținutul. Paginarea și aspectul pot varia în fișierul final. **Probă înainte de export** verifică separat titlurile și cuprinsul. Închide proba pentru a reveni la alegeri.
6. Apasă **Compilează în PDF…** sau butonul pentru formatul ales. Alege numele și destinația. După scriere apare calea fișierului.

**Conținut și opțiuni** revine la configurarea proiectului. În Opțiuni, alegerea specifică formatului are prioritate față de valorile generale. Verifică rezumatul de sus când schimbi formatul. **Salvează setările în proiect** păstrează configurația. Deschide **Documente și secțiuni** pentru bifele permanente și tipul de secțiune. Poți restrânge lista oricând. **Aspect** păstrează formatele și așezările de secțiuni.

## Fișiere separate

**Exportă documente / OPML / CSV** permite exportul individual al documentelor. Notele de lucru și sinopsisul sunt opționale. Pentru o imagine din proiect, deschide-o și alege **Salvează imaginea ca…**. Se copiază originalul.

## Proiecte .scrivx

În **Fișier → Importă**, alege **Importă proiect .scrivx…**, deschide dosarul .scriv și selectează fișierul .scrivx. Alege apoi unde să se creeze copia de lucru .scribner. Păstrează dosarul Files lângă fișierul .scrivx. Fără Files/Data sau Files/Docs, poți alege explicit doar structura, fără textele documentelor.

În **Fișier → Exportă**, comanda **Exportă proiect .scriv cu .scrivx…** creează un dosar de proiect. Transferă întregul dosar .scriv pentru a păstra textele. Folosește exportul din nou când dorești o copie actualizată.

## Performanță

Numărarea versiunilor salvate se face asincron. La schimbarea proiectului, aplicația oprește scanarea veche și calibrarea în curs. Pentru diagnostic, slow-ipc.json din profilul aplicației înregistrează local până la 50 de operații sincrone lente pe sesiune, cu ora, numele operației și durata. Nu include căi sau conținutul cărții. Cauza completă a blocajului intermitent rămâne în investigare.

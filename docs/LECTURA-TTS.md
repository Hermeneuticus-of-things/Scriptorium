# Export pentru lectură cu voce

În **Fișier → Compilează**, alege ce vrei să citești. „Doar manuscrisul” exclude dosarele suplimentare de început și final. Pentru un capitol sau un glosar, folosește „Aleg dosare și documente”. Verifică textul în Previzualizare, apoi alege fișierul de ieșire.

- **EPUB 3 · text adaptabil** este prima alegere pentru un cititor TTS care importă EPUB. Deschide fișierul .epub direct în cititor. Verifică limba în Metadate înainte de export.
- **EPUB 3 · lectură TTS cu Media Overlays** păstrează textul adaptabil și adaugă repere SMIL pentru titluri și blocuri de text. Conform [EPUB 3, §9.3.2.4](https://www.w3.org/TR/epub-33/#sec-tts), cititorul poate folosi sinteza vocală pentru fragmente fără audio. Durata înregistrărilor este zero. Cititorul stabilește durata redării. Alege un aspect care include titlurile dorite și verifică limba și selecția notelor. Dacă aplicația de lectură ignoră SMIL, textul rămâne disponibil. Dacă refuză fișierul, încearcă EPUB 3 adaptabil obișnuit.
- **DAISY 3 · textNCX** produce o arhivă .zip. Extrage toate cele patru fișiere împreună și deschide book.opf într-un cititor DAISY 3 compatibil cu textNCX. book.xml conține textul, nav.ncx cuprinsul și read.smil ordinea lecturii. Titlurile din conținutul compilat determină nivelurile navigării. Tabelele se citesc în ordinea celulelor, imaginile prin descrierea alternativă, unde există. Notele incluse în text se citesc în ordine, fără salt separat la note.

Ambele variante lasă vocea, viteza și evidențierea în seama cititorului. Previzualizarea verifică selecția și ordinea, iar paginarea depinde de dispozitiv. Exportul nu transmite text și nu creează înregistrări.

## Statistici

Deschide Statistici din Unelte sau din bara de jos. Cât timp totalul este incomplet, bara oferă acces la calcul în locul unui număr parțial. Totalul manuscrisului include documentele text din Manuscris. Obiectivul de scriere poate folosi un domeniu diferit. Titlurile din arbore și notele separate nu intră în calcul. Cuvintele cu cratimă internă se numără o dată. Procentele folosesc totalul cuvintelor, inclusiv cele ascunse prin filtre. Frazele și categoriile gramaticale sunt orientative. Estimările de pagini folosesc cantitatea de text indicată lângă fiecare rezultat. Pentru durata de lectură, alege ritmul în cuvinte pe minut.

## De evaluat ulterior

O comparație locală de voci românești ar trebui să măsoare pronunția numelor, cifrelor și abrevierilor, pauzele, intonația după mai multe pagini, timpul până la prima frază și consumul de memorie pe Windows. Evaluarea va folosi texte sintetice și va include verificarea licențelor înainte de orice distribuire. Exportul cu narațiune și sincronizare temporală rămâne o direcție separată.

Referințe tehnice pentru [EPUB 3](https://www.w3.org/TR/epub-33/) și [DAISY 3, secțiunea 7.4.10](https://daisy.org/activities/standards/daisy/daisy-3/z39-86-2005-r2012-specifications-for-the-digital-talking-book/).

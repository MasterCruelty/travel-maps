# Travel Maps

Un puzzle geografico quotidiano su più mappe: collega due **province italiane**, due **comuni o quartieri di Milano e Brianza**, due **Länder tedeschi**, due aree dell'**arco alpino**, due **nazioni** o due **regioni del mondo**, nominando quelli che attraverseresti lungo il tragitto, nel minor numero di mosse possibile.

**Gioca online: <https://mastercruelty.github.io/travel-maps/>**

Ispirato a [travle](https://travle.earth/ita), riscritto da zero in HTML, CSS e JavaScript, senza framework né build. Ogni mappa ha il suo puzzle quotidiano, e il progetto è pensato per aggiungerne altre (vedi [Aggiungere una mappa](#aggiungere-una-mappa)).

![Partita in corso su desktop](docs/screenshots/desktop.png)

## Mappe

Si sceglie la mappa dalle linguette in alto. Ognuna ha il suo puzzle quotidiano, i suoi salvataggi e le sue statistiche.

| Linguetta | Aree | Collegamenti tratteggiati | Distanza dei puzzle | Indirizzo |
| --- | --- | --- | --- | --- |
| **Italia** | 110 province | Stretto di Messina e traghetto Livorno–Olbia, per raggiungere Sicilia e Sardegna | 4–8 confini | `/` |
| **Milano** | 187 comuni della Città metropolitana di Milano e della provincia di Monza e della Brianza, più gli 88 quartieri (NIL) del comune di Milano | Strada: San Colombano al Lambro, staccato dal resto della città metropolitana, collegato a San Zenone al Lambro | da 4 confini fino ai due capi dell'area | `/?mappa=milano` |
| **Germania · Länder** | 16 Länder | — | 3–5 confini, con una tappa o un divieto nel quotidiano | `/?mappa=germania` |
| **Germania · Distretti** | 400 distretti (Kreise) | — | 4–7 confini | `/?mappa=distretti` |
| **Alpi · Regioni** | 62 aree di 10 nazioni (regioni italiane e francesi, Länder austriaci e tedeschi, cantoni svizzeri, Slovenia, contee croate e ungheresi, Liechtenstein, Monaco) | — | da 3 confini fino ai due capi dell'area | `/?mappa=alpi` |
| **Alpi · Province e distretti** | 394 aree: province italiane, dipartimenti francesi, distretti svizzeri (2014), austriaci e tedeschi, regioni statistiche slovene, contee croate e ungheresi | — | da 4 confini fino ai due capi dell'area | `/?mappa=alpiprovince` |
| **Mondo · Nazioni** | 199 nazioni | tunnel della Manica, ponti dell'Øresund e di re Fahd | 4–8 confini | `/?mappa=mondo` |
| **Mondo · Regioni** | 2972 regioni, stati e province | tunnel della Manica, ponti dell'Øresund, dello Storebælt, di re Fahd e di Johor | 8–20 confini | `/?mappa=regioni` |

- **Milano**: il comune di Milano non è un'unica area ma è diviso nei suoi 88 quartieri, che confinano tra loro e con i comuni intorno. Se scrivi "Milano" il gioco ti ricorda di indicare un quartiere. Per questo attraversare la città richiede più passi: i puzzle non hanno una distanza massima e possono capitare tratte come Legnano–Melzo (12 confini) o da un capo all'altro (fino a 17).
- **Germania**: sotto la linguetta un selettore sceglie tra **Länder** e **Distretti**, ognuno con quotidiano e statistiche propri. Per i Länder si accettano anche i nomi in tedesco (`Bayern`, `Hessen`, `NRW`…) e le sigle (`BY`, `HE`…). I distretti usano i nomi tedeschi; città e circondario omonimi sono distinti, ad esempio `München (città)` e `München (circondario)`.
- **Alpi**: l'arco alpino da Nizza a Vienna, con le aree fino a circa 150 km dalle montagne: a sud fino a Milano e Venezia, a nord fino a Monaco di Baviera e Stoccarda, a est fino a Zagabria e all'Istria. Dell'Ungheria ci sono solo Vas e Győr-Moson-Sopron, con i monti di Kőszeg e le colline di Sopron, ultime propaggini alpine. Un selettore sceglie tra **Regioni** e **Province e distretti**; i puzzle non hanno una distanza massima: possono capitare tratte come Milano–Monaco (7 confini), Milano–Stoccarda (11) o da un capo all'altro dell'area (fino a 17). La Svizzera è divisa in cantoni nelle regioni e in distretti nelle province: i distretti sono quelli del 2014, quindi non seguono le riforme successive (nei Grigioni dal 2016 ci sono le regioni), e gli otto cantoni senza distretti contano come un'area sola. Nomi uguali in nazioni diverse hanno la nazione tra parentesi, come `Baden (Austria)` e `Baden (Svizzera)`. Si accettano anche i nomi locali dei cantoni (`Graubünden`, `Vaud`) e dei dipartimenti.
- **Mondo**: come in travle, le nazioni senza confini terrestri (Giappone, Australia, Islanda…) si possono nominare ma non collegano nulla: si colorano di nero e non sono mai partenza o arrivo. La Francia comprende la Guyana francese, quindi confina con Brasile e Suriname.
  Sotto la linguetta un selettore sceglie tra **Nazioni** e **Regioni**. Le regioni sono le suddivisioni di primo livello di ogni nazione (stati USA, province cinesi, oblast russi…); dove sono molto minute sono accorpate nelle regioni statistiche o storiche: Italia, Francia e Spagna per regioni, Regno Unito per regioni inglesi più Scozia, Galles e Irlanda del Nord, e così Slovenia, Lettonia, Filippine, Uganda, Macedonia del Nord, Azerbaigian e Kosovo. Le nazioni sotto i 3000 km² restano un'unica area. Si accettano anche i nomi locali e inglesi (`Bayern`, `Tirol`, `Moscow`); i nomi uguali in nazioni diverse hanno la nazione tra parentesi, ad esempio `Limburgo (Belgio)`. La nazione si estrae prima della regione, così quelle con molte suddivisioni non compaiono più spesso delle altre. In allenamento si può scegliere un solo continente.
  I confini contesi seguono la posizione dell'Assemblea generale dell'ONU: la Crimea è disegnata con l'Ucraina, e il Sahara Occidentale è un territorio a parte.

## Come si gioca

- Ogni partita ha un'area di **partenza** e una di **arrivo**, alla distanza indicata nella tabella.
- Scrivi il nome di un'area qualsiasi della mappa: vinci quando quelli inseriti formano una **catena continua di aree confinanti** tra partenza e arrivo.
- I tentativi sono il numero minimo di aree necessarie più un margine: almeno 3 in più (4 a Milano, dove i nomi sono meno noti; 2 in Germania, dove i percorsi sono brevi), e circa l'80% del minimo per i percorsi lunghi (il 100% a Milano).
- Ogni area si colora in base a quanto allunga il percorso ideale:
  verde **✓** nessuna deviazione · ambra **+1**, **+2** · rosso **+3** e oltre · nero **✕** nessun collegamento via terra (solo nelle mappe del mondo). Il segno scritto rende l'esito leggibile anche senza distinguere i colori.
- Il punteggio è **Perfetto** se usi esattamente il numero minimo di aree, altrimenti **+N**.
- Il **suggerimento** funziona a livelli sul prossimo passo utile, calcolato a partire da ciò che hai già inserito: il primo aiuto ne mostra il contorno sulla mappa senza nome, il secondo le iniziali (es. `R_____ n___'E_____`). Ogni aiuto costa un tentativo; il nome compare solo quando lo indovini o a fine partita.
- La **direzione** è un aiuto gratuito: una freccia sulla mappa e un messaggio indicano il punto cardinale del prossimo passo utile rispetto a un'area già nota, senza mostrarne contorno o nome. Non costa tentativi, ma nel risultato e nella condivisione compare quante volte l'hai usata.
- Per arrenderti premi **Mi arrendo** due volte: la prima chiede conferma.
- Il risultato mette a confronto il **tuo percorso** e quello **ideale**, indica dove hai deviato e quanti percorsi minimi esistevano. La mappa finale mostra anche **fiumi, laghi, rilievi e città** (tranne a Milano, dove la fonte è troppo poco dettagliata); un pulsante li nasconde.
- A partita vinta compare **Lo sapevi?**: una curiosità sulla località di partenza e una su quella di arrivo, ognuna con la sua fonte.
- I collegamenti tratteggiati della tabella sopra contano come confini.
- Ogni scelta ha il suo suono: due note che salgono per il percorso ideale (sempre più acute se le scelte ideali sono di fila), una nota per la piccola deviazione, due che scendono per la grande, un tonfo per le aree senza collegamento via terra, un ronzio per i nomi sbagliati, una fanfara a partita vinta. I suoni sono generati dal browser, senza file audio; sul telefono errori e fine partita vibrano. L'altoparlante in alto li spegne, e la scelta resta salvata.
- La mappa si ingrandisce con due dita sul telefono, con la rotella sul computer o con i pulsanti **+** e **−**, e si sposta trascinandola. Ogni nuova mossa riporta la vista sulla partita; il pulsante con la bandiera mostra la mappa intera.

### Quotidiano, allenamento e archivio

- **Quotidiano**: lo stesso puzzle per tutti, cambia a mezzanotte (ora locale). La **mappa è nascosta**: all'inizio vedi solo partenza e arrivo, e ogni area che inserisci compare sulla cartina. La mappa intera, con i confini di regioni o province e i collegamenti tratteggiati, si svela a fine partita, che tu vinca, perda o ti arrenda. Le statistiche contano solo le partite quotidiane del giorno.
- **Allenamento**: partite casuali illimitate con la mappa sempre completa. Si sceglie la **durata** (Qualsiasi, Breve, Media, Lunga: tre fasce di distanza calcolate per ogni mappa) e si può aggiungere una **tappa obbligata**, un'area da cui il percorso deve passare. La tappa è scelta in modo che i due tratti non si sovrappongano e costringano a una deviazione vera; il minimo di aree da nominare non la conta. Con il **divieto** una zona non si può attraversare e il percorso libero più breve non vale più; il **ripasso** propone tratte che passano dalle aree mancate nelle partite precedenti.
- **Viaggio**: sette tratte collegate, l'arrivo di una è la partenza della seguente, con un punteggio unico. Ne parte uno nuovo ogni lunedì su ogni mappa. Una tratta completata vale le mosse oltre il minimo, una persa tutti i tentativi in più, più uno.
- **Archivio**: un calendario con tutti i quotidiani passati di ogni mappa, dal 1° gennaio 2024. Ogni giorno è colorato con il suo esito (perfetto, completato, perso, in corso) e si rigioca con la mappa nascosta come il giorno stesso; le partite d'archivio non entrano nella serie. Un puzzle si apre anche dall'indirizzo, ad esempio `?giorno=1000`, ed è il link che accompagna la condivisione del quotidiano.
- **Link sfida**: il pulsante **Sfida un amico** nel risultato copia un link con la stessa tratta, su qualsiasi mappa e con l'eventuale tappa, ad esempio `?da=CE&a=FI` (Caserta → Firenze), `?da=CE&a=FI&via=AQ` (con tappa all'Aquila), `?mappa=mondo&da=DEU&a=CHN&no=RUS` (senza passare dalla Russia) o `?mappa=milano&da=MI01&a=108033` (Duomo → Monza). Chi lo apre gioca la stessa partita in allenamento.

## Funzionalità

- **Mappa interattiva**: zoom automatico sulla zona della partita, nomi sulle aree scoperte (se due nomi si sovrappongono resta il più importante, l'altro si legge toccando l'area) e pulsante per vedere la mappa intera. Le aree troppo piccole hanno un segnaposto; meridiani, paralleli e scala grafica danno le proporzioni.
- **Autocompletamento** tollerante: accenti, apostrofi, sigle (`RM`) e nomi alternativi (`Reggio Emilia`, `Olbia`, `Bozen`…). Con Invio la provincia viene scelta solo se il testo non è ambiguo: `reggio` chiede quale delle due.
- **Risultato condivisibile** con griglia di emoji, conto alla rovescia al prossimo quotidiano e percorso ideale.
- **Statistiche** salvate nel browser: partite, percentuale di vittorie, serie di giorni consecutivi e distribuzione dei punteggi.
- **Traguardi** per ogni mappa (prima vittoria, partite perfette, vittorie senza aiuti, percorsi lunghi, tappe, serie di sette quotidiani, archivio, esplorazione, una vittoria su ogni mappa) e una **mappa esplorata** che colora le aree già toccate: partenze, arrivi, tappe e aree inserite. I traguardi appena sbloccati compaiono nel risultato.
- **App installabile**: da telefono o computer si aggiunge alla schermata Home e si apre senza la barra del browser. Un service worker conserva pagina, script e mappe già aperte, così dopo la prima visita il gioco funziona anche senza rete. Dalle impostazioni si scaricano tutte le mappe in una volta; dopo un aggiornamento si riscaricano solo i file cambiati.
- **Anteprima dei link**: condividendo l'indirizzo del gioco compare un'immagine con la mappa d'Italia e un percorso.
- Partita quotidiana **salvata** automaticamente: puoi chiudere la pagina e riprendere.
- **Progressi esportabili**: dalle impostazioni si salva un file con partite, statistiche e traguardi, da importare su un altro dispositivo.
- **Tema chiaro o scuro**, automatico o a scelta. Sul telefono il campo di testo resta sempre visibile sotto la mappa; sugli schermi larghi la mappa sta a sinistra e il gioco a destra. Navigazione da tastiera.

| Quotidiano | Allenamento | Milano | Germania | Alpi | Mondo |
| :---: | :---: | :---: | :---: | :---: | :---: |
| ![Quotidiano con la mappa nascosta](docs/screenshots/quotidiano.png) | ![Allenamento su mobile](docs/screenshots/mobile.png) | ![Milano dal Duomo a Monza attraverso i quartieri](docs/screenshots/milano.png) | ![Germania con un suggerimento](docs/screenshots/germania.png) | ![Alpi da Milano a Monaco di Baviera](docs/screenshots/alpi.png) | ![Mondo dal Portogallo alla Polonia](docs/screenshots/mondo.png) |

| Regioni del mondo | Risultato | Curiosità | Tema scuro | Regole |
| :---: | :---: | :---: | :---: | :---: |
| ![Regioni del mondo dalla Lombardia alla Baviera](docs/screenshots/regioni.png) | ![Risultato](docs/screenshots/risultato.png) | ![Curiosità a fine partita](docs/screenshots/curiosita.png) | ![Tema scuro](docs/screenshots/tema-scuro.png) | ![Regole](docs/screenshots/regole.png) |

| Tappa e direzione | Divieto | Viaggio | Archivio | Traguardi |
| :---: | :---: | :---: | :---: | :---: |
| ![Allenamento con la tappa all'Aquila e la freccia della direzione](docs/screenshots/tappa.png) | ![Dalla Germania alla Cina senza passare dalla Russia](docs/screenshots/divieto.png) | ![Viaggio settimanale](docs/screenshots/viaggio.png) | ![Archivio dei quotidiani](docs/screenshots/archivio.png) | ![Traguardi e mappa esplorata](docs/screenshots/traguardi.png) |

![Mappa delle Alpi a fine partita, con fiumi, rilievi e città](docs/screenshots/rilievi.png)

## Avvio in locale

### Con Docker

```bash
docker compose up --build
```

Poi apri <http://localhost:8000>. Per fermarlo: `docker compose down`.

L'immagine usa nginx con compressione gzip e un controllo di salute del container.

### Con Node.js

```bash
npm start
```

Avvia un piccolo server statico, senza dipendenze, su <http://localhost:8000>.

## Pubblicazione

Il workflow `.github/workflows/pages.yml` pubblica il gioco su GitHub Pages a ogni push su `main`, con `node tools/publish.mjs`: copia in `_site/` solo i file del gioco e aggiunge a ognuno una versione ricavata dal suo contenuto, così il browser riscarica soltanto ciò che è cambiato.

## Sviluppo

### Test

I test end-to-end usano [Playwright](https://playwright.dev) e girano su un browser desktop e su uno mobile emulato:

```bash
npm ci
npx playwright install chromium
npm test
```

Coprono tutte le mappe e il passaggio tra le linguette, il puzzle quotidiano con la mappa nascosta, l'allenamento, i salvataggi, l'autocompletamento, il tocco sui suggerimenti, i colori, i suggerimenti, la direzione, la sconfitta, la resa, le statistiche, i traguardi, l'archivio, le durate, la tappa, il divieto e il ripasso dell'allenamento, il viaggio, il calendario, l'esportazione dei progressi, i link sfida su tutte le mappe, lo zoom e il funzionamento senza rete. La CI (`.github/workflows/ci.yml`) li esegue con Node.js 22 a ogni pull request e a ogni push su `main`.

### Screenshot

```bash
npm run screenshots
```

Rigenera le immagini di questo README in `docs/screenshots/`. Usa sempre le stesse partite di allenamento (es. Caserta → Firenze, Duomo → Monza) e, per il quotidiano, una data fissa, così le immagini non cambiano da un giorno all'altro. Con `CHROMIUM_PATH` si può indicare un Chromium già installato.

```bash
npm run images
```

Rigenera le icone dell'app in `icons/` e l'anteprima dei link `og.png`. I PNG vengono riscritti senza metadati.

### Dati delle mappe

I file in `data/` (`italia.json`, `milano.json`, `germania.json`, `distretti.json`, `alpi.json`, `alpiprovince.json`, `mondo.json`, `regioni.json`) sono generati da `tools/build_data.py`:

```bash
pip install shapely
python3 tools/build_data.py            # tutte le mappe
python3 tools/build_data.py milano     # solo una
```

Per ogni mappa lo script:

1. scarica i confini da fonti pubblicate su GitHub, ognuna fissata a un commit preciso (vedi [Crediti](#crediti)); per Milano sostituisce il comune con i suoi 88 quartieri, ritagliati sul confine ufficiale del comune così da combaciare con i comuni vicini; per le regioni del mondo accorpa le suddivisioni troppo minute e unisce le aree sotto i 150 km² alla vicina; per le Alpi sceglie le aree in base alla distanza da un contorno approssimato delle montagne (130 km in Italia, ma non a sud della latitudine di Milano; 150 km in Germania; 70 km in Francia, 120 a nord-ovest della Svizzera; 90 km in Croazia) e ritaglia ogni nazione sul suo confine in Natural Earth, perché le fonti nazionali non combaciano lungo le frontiere;
2. calcola quali aree confinano tra loro;
3. aggiunge i collegamenti fissi (ponti, tunnel) e, in Italia e a Milano, collega le parti staccate (isole, exclavi) all'area più vicina, come un traghetto;
4. semplifica i confini mantenendo identici i tratti condivisi tra aree vicine;
5. ritaglia le terre emerse attorno alle aree di gioco (Natural Earth), disegnate in grigio perché il bordo della mappa non sembri mare; nel quotidiano a mappa nascosta non si vedono;
6. calcola per ogni area il punto in cui scrivere il nome, il riquadro per lo zoom e il contorno dei gruppi (regioni, province, continenti). Le mappe del mondo usano la proiezione Equal Earth. `regioni` va generata dopo `mondo`, da cui prende i nomi delle nazioni.

### Calendario dei puzzle

I quotidiani e i viaggi sono fissati in `data/calendar/<mappa>.json`, fino al 31 dicembre 2030: correggere una mappa non cambia i puzzle già usciti. Per aggiungere altri giorni:

```bash
node tools/build_calendar.mjs 2032-12-31
```

Le righe esistenti restano identiche, si aggiungono solo quelle mancanti. Oltre la fine del calendario il gioco genera i puzzle da sé. Se un'area viene unita a un'altra, `renamed` nei dati della mappa indica il nuovo codice, e i vecchi puzzle, link e salvataggi continuano a funzionare.

### Curiosità

Le curiosità di fine partita sono in `data/facts/<mappa>.json`, una voce per area:

```json
{ "FI": { "facts": ["...", "..."], "sources": ["https://..."] } }
```

Sono scritte a mano, una o due per area, verificate su fonti indicate in `sources` (Wikipedia, siti istituzionali, cataloghi dei beni culturali). Le regole: al massimo 220 caratteri, solo fatti duraturi (niente popolazione, sindaci o cronaca), tradizioni e ipotesi presentate come tali. Oggi coprono tutte le 110 province, 186 dei 187 comuni di Milano e Brianza, 82 degli 88 quartieri di Milano, i 16 Länder, 398 dei 400 distretti tedeschi, tutte le 199 nazioni e 741 delle 2972 regioni del mondo (Italia, Germania, Spagna, Francia, Regno Unito, Svizzera, Austria, Stati Uniti, Canada, Australia, Cina, Giappone, India, Brasile, Messico, Argentina, Russia, Turchia, Indonesia, Thailandia e gran parte di Vietnam, Moldavia e Burkina Faso). Nelle mappe delle Alpi hanno curiosità tutte le 62 regioni e tutte le 394 province e distretti, in parte riprese dalle stesse aree delle altre mappe. Per le aree senza curiosità il gioco mostra solo l'altra località. Un test controlla che ogni voce corrisponda a un'area della mappa, abbia una fonte valida e rispetti la lunghezza massima.

### Aggiungere una mappa

1. In `tools/build_data.py` aggiungi una funzione che carica le aree (codice, nome, gruppo, geometria) e una voce a `MAPS` con tolleranze e proiezione, poi rigenera i dati.
2. In `js/maps.js` aggiungi la stessa chiave a `MAPS`, con i testi (singolare e plurale, messaggi), il prefisso dei salvataggi e la distanza dei puzzle.
3. In `index.html` aggiungi la linguetta con `data-map="<chiave>"`.
4. Aggiungi la chiave all'elenco in `tools/build_calendar.mjs` ed eseguilo per fissare i puzzle.

## Struttura

```
├── index.html, style.css            pagina e stile
├── js/                              il gioco, un file per argomento (mappe, puzzle, disegno, mosse…)
├── sw.js, manifest.webmanifest      app installabile e copia offline
├── icons/, og.png                   icone dell'app e anteprima dei link
├── data/<mappa>.json                aree, confini e disegno di ogni mappa (generati)
├── data/calendar/                   puzzle quotidiani e viaggi già fissati
├── data/detail/                     fiumi, laghi, rilievi e città di fine partita
├── data/facts/                      curiosità di fine partita per ogni mappa
├── tools/
│   ├── build_data.py                genera i dati delle mappe dai confini ufficiali
│   ├── build_calendar.mjs           fissa i puzzle dei prossimi anni
│   ├── publish.mjs                  prepara la cartella da pubblicare
│   ├── serve.mjs                    server statico per `npm start` e per i test
│   ├── screenshots.mjs              genera gli screenshot del README
│   └── images.mjs                   genera icone e anteprima dei link
├── tests/game.spec.js               test end-to-end
├── playwright.config.js             configurazione dei test (desktop e mobile)
├── Dockerfile, docker-compose.yml, nginx.conf
└── .github/workflows/               CI e pubblicazione su GitHub Pages
```

## Supporta il progetto

Il gioco è gratuito e senza pubblicità. Se ti piace puoi [offrirmi un caffè su PayPal](https://paypal.me/mastercruelty).

## Crediti

- Idea e meccanica di gioco: [travle](https://travle.earth) di Oisín Carroll (Teuteuf Games).
- Confini di province e comuni: dati ISTAT con licenza CC BY 4.0, distribuiti da [openpolis/geojson-italy](https://github.com/openpolis/geojson-italy) (province, nomi e codici) e da [l1n00/confini-comuni-istat](https://github.com/l1n00/confini-comuni-istat) (confini comunali dettagliati, Istat, *Confini delle unità amministrative a fini statistici al 1° gennaio 2026*, versione non generalizzata).
- Quartieri di Milano: NIL (Nuclei d'Identità Locale) dal portale open data del Comune di Milano, nella conversione di [abahgat/opendata-milano](https://github.com/abahgat/opendata-milano).
- Nazioni, regioni del mondo, Länder, dipartimenti francesi, cantoni svizzeri e regioni slovene: [Natural Earth](https://www.naturalearthdata.com), pubblico dominio, da [nvkelso/natural-earth-vector](https://github.com/nvkelso/natural-earth-vector).
- Fiumi, laghi, rilievi e città: Natural Earth, pubblico dominio.
- Regioni del Marocco: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licenza ODbL, da [geoBoundaries](https://www.geoboundaries.org).
- Distretti svizzeri: comuni 2014 di swisstopo (VEC200), [licenza per i geodati gratuiti di swisstopo](https://github.com/greenore/swiss-maps/blob/master/LICENSE-GEODATA), dal repository [greenore/swiss-maps](https://github.com/greenore/swiss-maps); i distretti si ottengono unendo i comuni.
- Distretti austriaci: Statistik Austria, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), nella conversione GeoJSON di [ginseng666/GeoJSON-TopoJSON-Austria](https://github.com/ginseng666/GeoJSON-TopoJSON-Austria) (Flooh Perlot, CC BY 4.0).
- Distretti tedeschi: © GeoBasis-DE / BKG 2018, VG250, [Datenlizenz Deutschland – Namensnennung 2.0](https://www.govdata.de/dl-de/by-2-0), nella conversione GeoJSON di [opendatalab-de/simple-geodata-selector](https://github.com/opendatalab-de/simple-geodata-selector); Eisenach è unita al Wartburgkreis come dal 2021.
- Tutte le geometrie sono semplificate per l'uso sul web.
- Curiosità: testi originali basati sulle fonti indicate per ogni voce in `data/facts/`.

Codice rilasciato con licenza [MIT](LICENSE).

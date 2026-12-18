# LUIGI – Diario Personale

Diario personale di calisthenics, allenamenti, peso corporeo e progressi fisici, con identità CINQUEXIA.

App PWA progettata per iPhone.

## Avvio e pubblicazione

LUIGI è una Progressive Web App statica, senza dipendenze o servizi esterni. Per provarla in locale usa un server HTTP, ad esempio:

```sh
python3 -m http.server 8000
```

Poi apri `http://localhost:8000`. IndexedDB e il service worker richiedono un contesto sicuro (HTTPS o localhost). Le foto e gli altri dati rimangono nel browser del dispositivo; esporta regolarmente un backup JSON, che include anche le immagini.

Per pubblicare su GitHub Pages:

1. Pubblica il branch `main` dalle impostazioni **Settings → Pages**, selezionando la cartella principale come sorgente.
2. Attendi il completamento della pubblicazione e apri l'URL HTTPS del sito.
3. Su iPhone, apri il sito con Safari e scegli **Condividi → Aggiungi alla schermata Home**.

Il file `manifest.webmanifest` e gli asset usano percorsi relativi, compatibili anche con un sito Pages sotto una sottocartella.

## Dati e funzionalità

- Diario modificabile degli allenamenti, con esercizi prescritti ed eseguiti, difficoltà, recupero e note.
- Programmi separati **Progressive Calisthenics** (cinque settimane) e **Iron Force Beginner** (tre sessioni).
- Storico delle pesate con grafico, shaker, fotografie, calendario e statistiche.
- Foto persistenti in IndexedDB, scattabili o selezionabili dal dispositivo e confrontabili tra loro.
- Backup completo esportabile/importabile in JSON. Il ripristino sostituisce i dati locali dopo conferma.
- Profilo personale modificabile, salvato in IndexedDB insieme agli altri dati locali.
- Funzionamento offline dopo il primo caricamento online, nei limiti del supporto del browser.

Tutti i dati sono conservati localmente nel browser e non vengono sincronizzati con un account. Cancellare i dati del browser può eliminare anche il diario: conserva un backup in un luogo sicuro.

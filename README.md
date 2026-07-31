# MacroScanner

App web mobile-first per stimare calorie e macronutrienti di un pasto a partire
da una singola foto, usando l'API multimodale di **Google Gemini** (piano
gratuito). Ogni valore stimato è restituito come **intervallo min–max**, non
come numero secco, per riflettere l'incertezza reale di una stima da foto.

## Come funziona

1. Dalla homepage tocchi **"Scatta o carica una foto"** e selezioni/scatti una
   foto del pasto (su mobile si apre direttamente la fotocamera grazie a
   `capture="environment"`).
2. L'immagine viene convertita in base64 nel browser e inviata a
   `POST /api/analyze`.
3. L'endpoint chiama **Gemini** (`gemini-2.5-flash`) in modalità multimodale,
   con **JSON mode** (`responseSchema` tipizzato con l'enum `Type` del SDK)
   che vincola la risposta a uno schema preciso — quindi il modello restituisce
   sempre e solo JSON valido, senza testo extra da ripulire. Ogni campo
   (porzione, calorie, proteine, carboidrati, grassi) è un oggetto `{min, max}`.
4. Il risultato viene mostrato in una card con le calorie (punto medio
   dell'intervallo) in evidenza, il range completo subito sotto, e tre barre
   proporzionali per i macronutrienti che visualizzano direttamente il range
   min–max.
5. Stato di caricamento (spinner), errori di rete/API ed errori **429**
   (limite di richieste del piano gratuito) sono gestiti in UI. Sui 429 la
   route API riprova automaticamente con **backoff esponenziale (1s, 2s,
   4s)** prima di arrendersi e restituire un errore leggibile al frontend.
6. In fondo alla pagina è sempre visibile un **disclaimer**: le stime sono
   generate da un'AI e hanno scopo indicativo, non sostituiscono un piano
   nutrizionale professionale.
7. Dalla card risultato puoi toccare **"Condividi risultato"**: l'app genera
   al volo uno screenshot brandizzato della card (via `html-to-image`) e lo
   condivide, insieme alla foto originale del pasto, tramite il pannello di
   condivisione nativo del sistema (Web Share API — WhatsApp, Instagram,
   Note, ecc.). Su browser senza supporto alla condivisione di file (es.
   desktop) scarica direttamente l'immagine del risultato.

## Stack

- **Next.js 16** (App Router) + **TypeScript**
- **Tailwind CSS 4** (tema custom nei toni bordeaux `#780000`, con animazioni
  di ingresso/transizione definite come `@utility` in `globals.css`)
- **`@google/genai`** per la chiamata a Gemini, eseguita **solo lato server**
  in una Route Handler (`src/app/api/analyze/route.ts`) — la chiave API non
  viene mai esposta al client
- Deploy su **Railway** (server Node.js persistente, `next start` legge
  nativamente la `PORT` che Railway inietta — nessuna configurazione extra)

## Architettura: provider di visione astratto

La chiamata al modello AI è isolata in **`src/lib/vision.ts`** dietro
un'interfaccia `VisionProvider`:

```ts
export interface VisionProvider {
  analyzeMeal(input: MealPhotoInput): Promise<MealAnalysis>;
}
```

`src/app/api/analyze/route.ts` dipende solo da questa interfaccia (via
`getVisionProvider()`), mai direttamente dall'SDK di Gemini. Per cambiare
provider in futuro (es. tornare a Claude o passare a OpenAI):

1. scrivi una nuova classe che implementa `VisionProvider` in `lib/vision.ts`
   (o in un file a parte);
2. restituiscila da `getVisionProvider()` al posto di `GeminiVisionProvider`.

Nessun'altra parte dell'app (route API, componenti, tipi) deve cambiare.

## Setup locale

```bash
npm install
cp .env.example .env.local
# apri .env.local e incolla la tua chiave Gemini in GEMINI_API_KEY
npm run dev
```

Apri [http://localhost:3000](http://localhost:3000) — su mobile puoi anche
usare la tua rete locale (`npm run dev -- -H 0.0.0.0`) per testare la
fotocamera da telefono.

## Dove ottenere e dove inserire la GEMINI_API_KEY

La variabile d'ambiente richiesta è **`GEMINI_API_KEY`** (vedi
`.env.example`).

- **Dove ottenerla**: [aistudio.google.com/apikey](https://aistudio.google.com/apikey) —
  basta un account Google, il piano gratuito (Free tier) non richiede carta
  di credito. Clicca "Create API key", scegli o crea un progetto Google
  Cloud, copia la chiave (inizia con `AIzaSy...`).

- **In locale**: crea un file `.env.local` (ignorato da git) nella root del
  progetto con:

  ```
  GEMINI_API_KEY=AIzaSy...
  ```

- **Su Railway**: apri il progetto → tab **Variables** → aggiungi
  `GEMINI_API_KEY` con il valore della tua chiave → Railway fa
  automaticamente un nuovo deploy quando salvi una variabile.

La chiave **non è mai hardcoded** nel codice: viene letta solo lato server con
`process.env.GEMINI_API_KEY` dentro `lib/vision.ts`.

### Limiti del piano gratuito

Il free tier di Gemini ha un limite di richieste (per minuto e per giorno)
legato al tuo account/progetto. Il numero esatto può cambiare nel tempo:
verificalo dal tuo pannello personale su
[aistudio.google.com/rate-limit](https://aistudio.google.com/rate-limit)
prima di affidarti a una cifra specifica. Per restare resiliente a questi
limiti, l'app riprova automaticamente (fino a 3 volte, con attese di 1s, 2s
e 4s) quando Gemini risponde con `429`, prima di mostrare un errore
all'utente.

## Deploy su Railway

Il repository è già pushato su GitHub
([danymonta/alpha-macro-scanner](https://github.com/danymonta/alpha-macro-scanner)),
quindi il modo più semplice è collegarlo direttamente da lì:

### Da dashboard (consigliato, nessun CLI/login da terminale)

1. Vai su [railway.app](https://railway.app) e accedi (anche con l'account
   GitHub).
2. **New Project → Deploy from GitHub repo** → seleziona
   `danymonta/alpha-macro-scanner`.
3. Railway rileva automaticamente che è un'app Next.js (builder **Nixpacks**)
   ed esegue `npm run build` per la build e `npm run start` per l'avvio —
   non serve `Dockerfile` né configurazione aggiuntiva.
4. Tab **Variables** del progetto → aggiungi `GEMINI_API_KEY` con la tua
   chiave (vedi sezione sopra per dove ottenerla). Railway rifà
   automaticamente il deploy quando salvi la variabile.
5. Tab **Settings → Networking** → **Generate Domain** per ottenere l'URL
   pubblico (dominio `*.up.railway.app`, oppure collega un dominio custom).

### Da CLI (alternativa)

Il login è interattivo (apre il browser), quindi va lanciato da un terminale
in cui puoi completare l'autenticazione — non da qui:

```bash
npm i -g @railway/cli
railway login          # apre il browser per l'autenticazione
railway init           # oppure `railway link` se il progetto esiste già
railway variables --set GEMINI_API_KEY=AIzaSy...
railway up              # builda e fa il deploy della directory corrente
railway domain           # genera/mostra il dominio pubblico
```

### Note tecniche per Railway

- `next start` legge nativamente la variabile `PORT` che Railway inietta a
  runtime (vedi CLI reference di Next.js: `-p`/`--port`, default 3000, **env:
  PORT**) — nessuna modifica al codice necessaria.
- `package.json` include `"engines": {"node": ">=20.9.0"}` (il minimo
  richiesto da Next.js 16) così Nixpacks installa una versione di Node
  compatibile.
- A differenza di Vercel, su Railway il server Next.js gira come processo
  Node persistente, non come funzioni serverless: le direttive
  `export const runtime`/`maxDuration` nella route restano innocue ma non
  hanno effetto (sono hint specifici per piattaforme serverless).

## Struttura principale

```
src/
  app/
    page.tsx                 # Homepage mobile-first (tema bordeaux + animazioni)
    layout.tsx                # Layout + metadata
    globals.css                # Tema colore (@theme) + animazioni (@utility/@keyframes)
    api/analyze/route.ts      # Route Handler: valida l'input e chiama il vision provider
  lib/
    vision.ts                  # Astrazione provider AI (Gemini) + retry sui 429/503
    types.ts                   # Tipi condivisi (MealAnalysis, Range, ...)
  components/
    PhotoPicker.tsx            # Pulsante scatta/carica foto
    Spinner.tsx                # Indicatore di caricamento
    ResultCard.tsx              # Card risultato (calorie + macro + range) + condivisione
    MacroBar.tsx                 # Barra proporzionale con range min–max
```

## Note

- Le stime nutrizionali sono generate da un modello AI e vanno considerate
  **indicative**, non un dato certificato — vedi il disclaimer sempre
  visibile in fondo all'app.
- Formati immagine supportati: JPEG, PNG, WEBP, GIF (limite ~15MB lato
  server).
- Se `GEMINI_API_KEY` non è impostata, `/api/analyze` risponde con `500` e
  un messaggio d'errore generico (senza esporre dettagli interni).
- Sui `429`/`503` di Gemini (rate limit o modello sovraccarico), dopo aver
  esaurito i retry la route risponde `429` con un messaggio chiaro per
  l'utente ("riprova tra qualche secondo").
- `gemini-2.5-flash` ha di default un budget di "thinking" dinamico che, per
  un task di sola estrazione JSON come questo, può consumare tutto l'output
  prima di scrivere la risposta finale (`response.text` vuoto). In
  `lib/vision.ts` il thinking è disabilitato esplicitamente
  (`thinkingConfig: { thinkingBudget: 0 }`) e `maxOutputTokens` è alzato a
  2048 — se in produzione ricompare l'errore generico "il servizio non è
  riuscito a elaborare questa foto", controlla i log del deploy (Railway →
  Deployments → deployment attivo → Logs): `lib/vision.ts` logga lo
  `status`/messaggio dell'errore Gemini, il `finishReason` quando la
  risposta arriva vuota, e i primi 500 caratteri di un JSON non valido o con
  forma inattesa.
- La condivisione (Web Share API con file) richiede HTTPS ed è supportata
  soprattutto su browser mobile; su browser senza supporto l'app scarica
  l'immagine del risultato invece di aprire il pannello di condivisione.

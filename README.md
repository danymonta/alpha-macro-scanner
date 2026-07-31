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

## Stack

- **Next.js 16** (App Router) + **TypeScript**
- **Tailwind CSS 4** (tema custom nei toni bordeaux `#780000`, con animazioni
  di ingresso/transizione definite come `@utility` in `globals.css`)
- **`@google/genai`** per la chiamata a Gemini, eseguita **solo lato server**
  in una Route Handler (`src/app/api/analyze/route.ts`) — la chiave API non
  viene mai esposta al client
- Deploy pensato per **Vercel**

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

- **Su Vercel**: Project → **Settings → Environment Variables**, aggiungi
  `GEMINI_API_KEY` con il valore della tua chiave, seleziona gli ambienti
  (Production/Preview/Development) e fai un nuovo deploy.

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

## Deploy su Vercel

1. Pusha il repository su GitHub (o GitLab/Bitbucket).
2. Su [vercel.com/new](https://vercel.com/new) importa il repository — Vercel
   rileva automaticamente Next.js, non serve configurazione aggiuntiva.
3. Prima del primo deploy (o subito dopo), aggiungi la variabile d'ambiente
   `GEMINI_API_KEY` in **Settings → Environment Variables** come descritto
   sopra.
4. Deploy. L'endpoint `/api/analyze` gira come funzione serverless Node.js
   (`export const runtime = "nodejs"` nella route).

In alternativa, da CLI:

```bash
npm i -g vercel
vercel
vercel env add GEMINI_API_KEY
vercel --prod
```

## Struttura principale

```
src/
  app/
    page.tsx                 # Homepage mobile-first (tema bordeaux + animazioni)
    layout.tsx                # Layout + metadata
    globals.css                # Tema colore (@theme) + animazioni (@utility/@keyframes)
    api/analyze/route.ts      # Route Handler: valida l'input e chiama il vision provider
  lib/
    vision.ts                  # Astrazione provider AI (Gemini) + retry sui 429
    types.ts                   # Tipi condivisi (MealAnalysis, Range, ...)
  components/
    PhotoPicker.tsx            # Pulsante scatta/carica foto
    Spinner.tsx                # Indicatore di caricamento
    ResultCard.tsx              # Card risultato (calorie + macro + range)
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
- Sui `429` di Gemini, dopo aver esaurito i retry, la route risponde `429`
  con un messaggio chiaro per l'utente ("riprova tra qualche secondo").

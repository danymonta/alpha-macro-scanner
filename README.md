# MacroScanner

App web mobile-first per stimare calorie e macronutrienti di un pasto a partire
da una singola foto, usando l'API Anthropic (Claude, modello con visione).

## Come funziona

1. Dalla homepage tocchi **"Scatta o carica una foto"** e selezioni/scatti una
   foto del pasto (su mobile si apre direttamente la fotocamera grazie a
   `capture="environment"`).
2. L'immagine viene convertita in base64 nel browser e inviata a
   `POST /api/analyze`.
3. L'endpoint chiama l'API Anthropic (`claude-opus-5`, con supporto immagini)
   chiedendo una stima strutturata (nome piatto, porzione in grammi, calorie,
   proteine, carboidrati, grassi) vincolata a uno schema JSON — quindi la
   risposta del modello è **sempre e solo JSON**, senza testo extra da
   ripulire.
4. Il risultato viene mostrato in una card con le calorie in evidenza e tre
   barre proporzionali per i macronutrienti.
5. Stato di caricamento (spinner) ed errori di rete/API sono gestiti in UI.

## Stack

- **Next.js 15** (App Router) + **TypeScript**
- **Tailwind CSS 4** per lo stile mobile-first
- **`@anthropic-ai/sdk`** per la chiamata al modello, eseguita **solo lato
  server** in una Route Handler (`src/app/api/analyze/route.ts`) — la chiave
  API non viene mai esposta al client
- Deploy pensato per **Vercel**

## Setup locale

```bash
npm install
cp .env.example .env.local
# apri .env.local e incolla la tua chiave Anthropic in ANTHROPIC_API_KEY
npm run dev
```

Apri [http://localhost:3000](http://localhost:3000) — su mobile puoi anche
usare la tua rete locale (`npm run dev -- -H 0.0.0.0`) per testare la
fotocamera da telefono.

## Dove inserire la API key

La variabile d'ambiente richiesta è **`ANTHROPIC_API_KEY`** (vedi
`.env.example`).

- **In locale**: crea un file `.env.local` (ignorato da git) nella root del
  progetto con:

  ```
  ANTHROPIC_API_KEY=sk-ant-...
  ```

- **Su Vercel**: Project → **Settings → Environment Variables**, aggiungi
  `ANTHROPIC_API_KEY` con il valore della tua chiave (puoi ottenerla da
  [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys)),
  seleziona gli ambienti (Production/Preview/Development) e fai un nuovo
  deploy.

La chiave **non è mai hardcoded** nel codice: viene letta solo lato server con
`process.env.ANTHROPIC_API_KEY` dentro la Route Handler.

## Deploy su Vercel

1. Pusha il repository su GitHub (o GitLab/Bitbucket).
2. Su [vercel.com/new](https://vercel.com/new) importa il repository — Vercel
   rileva automaticamente Next.js, non serve configurazione aggiuntiva.
3. Prima del primo deploy (o subito dopo), aggiungi la variabile d'ambiente
   `ANTHROPIC_API_KEY` in **Settings → Environment Variables** come descritto
   sopra.
4. Deploy. L'endpoint `/api/analyze` gira come funzione serverless Node.js
   (`export const runtime = "nodejs"` nella route).

In alternativa, da CLI:

```bash
npm i -g vercel
vercel
vercel env add ANTHROPIC_API_KEY
vercel --prod
```

## Struttura principale

```
src/
  app/
    page.tsx                 # Homepage mobile-first
    layout.tsx                # Layout + metadata
    api/analyze/route.ts      # Route Handler: chiama l'API Anthropic
  components/
    PhotoPicker.tsx            # Pulsante scatta/carica foto
    Spinner.tsx                # Indicatore di caricamento
    ResultCard.tsx              # Card risultato (calorie + macro)
    MacroBar.tsx                 # Barra proporzionale per singolo macro
  lib/
    types.ts                   # Tipi condivisi client/server (MealAnalysis, ...)
```

## Note

- Le stime nutrizionali sono generate da un modello AI e vanno considerate
  **indicative**, non un dato certificato.
- Formati immagine supportati: JPEG, PNG, WEBP, GIF (limite ~15MB lato
  server).
- Se `ANTHROPIC_API_KEY` non è impostata, `/api/analyze` risponde con
  `500` e un messaggio d'errore generico (senza esporre dettagli interni).

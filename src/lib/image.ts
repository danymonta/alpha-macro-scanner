/**
 * Prepara lato client l'immagine di un pasto prima dell'invio a
 * /api/analyze: la ridimensiona (le foto da fotocamera sono spesso
 * 3000-4000px e diversi MB) e la ricomprime in JPEG. Questo riduce upload
 * lenti, il rischio di superare limiti di dimensione lato provider e i
 * token immagine consumati da Gemini — utile soprattutto sul piano
 * gratuito. `createImageBitmap` con `imageOrientation: "from-image"`
 * applica anche la rotazione EXIF corretta, che il canvas da solo non
 * gestisce sempre in modo affidabile.
 */

const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.85;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () =>
      reject(reader.error ?? new Error("Lettura file fallita"));
    reader.readAsDataURL(file);
  });
}

export async function prepareImageForUpload(file: File): Promise<string> {
  try {
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // Alcuni browser non supportano l'opzione imageOrientation.
      bitmap = await createImageBitmap(file);
    }

    const scale = Math.min(
      1,
      MAX_DIMENSION / Math.max(bitmap.width, bitmap.height),
    );
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Contesto canvas 2D non disponibile.");

    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
  } catch (err) {
    // Se l'ottimizzazione fallisce per qualunque motivo (formato non
    // supportato dal canvas, browser datato, ecc.) non blocchiamo
    // l'utente: si invia il file originale così com'è.
    console.warn(
      "Ottimizzazione immagine non riuscita, uso il file originale:",
      err,
    );
    return readFileAsDataUrl(file);
  }
}

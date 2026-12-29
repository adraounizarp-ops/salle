import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url';

/**
 * Le lecteur de code-barres. Safari n'en a pas d'intégré : on charge zxing,
 * depuis notre propre adresse, au premier scan seulement.
 */
let pret: Promise<(image: ImageData | Blob) => Promise<string | null>> | null = null;

export const lecteur = () => {
  pret ??= import('zxing-wasm/reader').then(({ prepareZXingModule, readBarcodes }) => {
    prepareZXingModule({ overrides: { locateFile: (f: string, dossier: string) => (f.endsWith('.wasm') ? wasm : dossier + f) } });
    return async (image: ImageData | Blob) => {
      const l = await readBarcodes(image, { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 1 });
      return l.find((x) => x.isValid)?.text ?? null;
    };
  });
  pret.catch(() => { pret = null; });
  return pret;
};

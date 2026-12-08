interface PdfDocument {
  readonly numPages: number;
}

/** The slice of `unpdf` used here; the package ships ESM types only, unreadable under `commonjs` resolution. */
interface UnpdfModule {
  getDocumentProxy(data: Uint8Array): Promise<PdfDocument>;
  extractText(
    pdf: PdfDocument,
    options: { mergePages: false },
  ): Promise<{ totalPages: number; text: string[] }>;
}

const UNPDF_PACKAGE: string = 'unpdf';
const loadUnpdf = (): Promise<UnpdfModule> =>
  import(UNPDF_PACKAGE) as Promise<UnpdfModule>;

export const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_PDF_PAGES = 200;

export class PdfTextError extends Error {}

/** Plain text of a PDF, pages joined by blank lines. Scanned PDFs have no text layer. */
export async function pdfToText(
  bytes: Uint8Array,
): Promise<{ text: string; pages: number }> {
  if (bytes.byteLength > MAX_PDF_BYTES) {
    throw new PdfTextError('The PDF is larger than 10 MB.');
  }
  try {
    const unpdf = await loadUnpdf();
    const pdf = await unpdf.getDocumentProxy(new Uint8Array(bytes));
    if (pdf.numPages > MAX_PDF_PAGES) {
      throw new PdfTextError(`The PDF has more than ${MAX_PDF_PAGES} pages.`);
    }
    const { text, totalPages } = await unpdf.extractText(pdf, {
      mergePages: false,
    });
    const joined = text
      .map(page => page.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('\n\n');
    if (!joined) {
      throw new PdfTextError(
        'The PDF has no selectable text (it may be a scan).',
      );
    }
    return { text: joined, pages: totalPages };
  } catch (error) {
    if (error instanceof PdfTextError) throw error;
    throw new PdfTextError('The PDF could not be read.');
  }
}

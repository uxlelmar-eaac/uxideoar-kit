/** What the research upload takes: PDFs up to 10 MB, text and Markdown up to 1 MB. */
export const SOURCE_FILE_ACCEPT = '.pdf,.txt,.md,.markdown,application/pdf,text/plain,text/markdown';
const PDF_MAX_BYTES = 10 * 1024 * 1024;
const TEXT_MAX_BYTES = 1024 * 1024;

/** A Spanish reason the file cannot be a source, or null when it can. */
export function sourceFileProblem(file: Pick<File, 'name' | 'size'>): string | null {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) return file.size > PDF_MAX_BYTES ? 'El PDF pasa de 10 MB.' : null;
  if (/\.(txt|md|markdown)$/.test(name)) return file.size > TEXT_MAX_BYTES ? 'El texto pasa de 1 MB.' : null;
  return 'Sube un PDF, un .txt o un .md (los .docx, guárdalos como PDF).';
}

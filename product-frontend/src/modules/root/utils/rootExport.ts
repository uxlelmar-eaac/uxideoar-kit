/**
 * Une los CSV paginados de `exportAllUsers` en uno solo. Si una página repite
 * la cabecera, se descarta (solo la conserva la primera); si no la trae, se
 * respeta tal cual.
 */
export function joinCsvChunks(chunks: string[]): string {
  if (chunks.length === 0) return '';
  const [first, ...rest] = chunks;
  const header = first.split('\n', 1)[0];
  const body = rest.map(chunk => {
    const lines = chunk.split('\n');
    return lines[0] === header ? lines.slice(1).join('\n') : chunk;
  });
  return `${[first, ...body].filter(part => part.trim() !== '').join('\n')}\n`;
}

/** cyrb53: resumo curto e estável de um texto (não é criptográfico; serve para reconhecer repetições). */
function resumo(texto: string, semente: number): string {
  let h1 = 0xdeadbeef ^ semente, h2 = 0x41c6ce57 ^ semente;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}

/**
 * Impressão digital do CONTEÚDO do arquivo: não muda ao renomear, reordenar linhas ou
 * salvar de novo em outro formato com os mesmos valores. Qualquer valor alterado muda o resultado.
 */
export function impressaoDoArquivo(linhas: Record<string, unknown>[]): string {
  const texto = linhas
    .map((l) => JSON.stringify(Object.keys(l).sort().map((k) => [k.trim().toLowerCase(), String(l[k] ?? '').trim()])))
    .sort()
    .join('\n');
  return `${resumo(texto, 1)}${resumo(texto, 2)}-${linhas.length}`;
}

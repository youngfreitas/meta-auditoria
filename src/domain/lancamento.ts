/** Só dígitos e sem zeros à esquerda: "088" e "0,88" viram "88"; "0" continua "0". */
export function normalizarProducao(texto: string): string {
  return texto.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
}

/** Alterar ou apagar um valor já preenchido (maior que zero) pede confirmação. */
export function exigeConfirmacao(salvo: number | null | undefined, novo: number | null): boolean {
  return salvo != null && salvo > 0 && salvo !== novo;
}

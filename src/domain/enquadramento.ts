export interface EnquadramentoInput {
  contract_id?: string | null;
  termo_referencia_id?: string | null;
  aditivo_id?: string | null;
  apostilamento_id?: string | null;
  plano_trabalho_ref?: string | null;
  data_inicio?: string | null;
  data_fim?: string | null;
}

/** Instrumentos do contrato escolhido (usados para conferir pertencimento). */
export interface InstrumentosContrato {
  termo_referencia_id?: string | null;
  aditivo_ids: string[];
  apostilamento_ids: string[];
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Retorna lista de erros (vazia = válido). Só o contrato é obrigatório; demais instrumentos são opcionais. */
export function validarEnquadramento(input: EnquadramentoInput, contrato: InstrumentosContrato | null): string[] {
  const erros: string[] = [];
  if (!input.contract_id) erros.push('Selecione o contrato ou convênio.');
  else if (!contrato) erros.push('Contrato ou convênio não encontrado.');
  else {
    if (input.termo_referencia_id && input.termo_referencia_id !== contrato.termo_referencia_id)
      erros.push('O Termo de Referência não pertence ao contrato escolhido.');
    if (input.aditivo_id && !contrato.aditivo_ids.includes(input.aditivo_id))
      erros.push('O aditivo não pertence ao contrato escolhido.');
    if (input.apostilamento_id && !contrato.apostilamento_ids.includes(input.apostilamento_id))
      erros.push('O apostilamento não pertence ao contrato escolhido.');
  }
  if (input.data_inicio && !ISO.test(input.data_inicio)) erros.push('Data de início inválida.');
  if (input.data_fim && !ISO.test(input.data_fim)) erros.push('Data de fim inválida.');
  if (input.data_inicio && input.data_fim && ISO.test(input.data_inicio) && ISO.test(input.data_fim) && input.data_fim < input.data_inicio)
    erros.push('A data de fim não pode ser anterior à data de início.');
  return erros;
}

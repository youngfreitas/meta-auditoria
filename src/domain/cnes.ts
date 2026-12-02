import { normalizarCnes } from './importacao';

/** Valida o CNES do cadastro de unidade: obrigatório, só dígitos, até 7 (completa com zeros à esquerda). */
export function validarCnes(v: unknown): { cnes: string; erro: null } | { cnes: null; erro: string } {
  const bruto = String(v ?? '').trim();
  if (!bruto) return { cnes: null, erro: 'Informe o CNES da unidade.' };
  if (!/^\d+$/.test(bruto)) return { cnes: null, erro: 'O CNES deve ter só números.' };
  if (bruto.length > 7) return { cnes: null, erro: 'O CNES tem 7 dígitos.' };
  const cnes = normalizarCnes(bruto);
  if (/^0+$/.test(cnes)) return { cnes: null, erro: 'CNES inválido.' };
  return { cnes, erro: null };
}

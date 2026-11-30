import type Database from 'better-sqlite3';
import { aplicarContratoReal } from './aplicarContratoReal';
import { aplicarPlanilhasLoteI } from './aplicarPlanilhasLoteI';

/**
 * Cargas únicas de dados reais, na ordem em que dependem umas das outras. Cada uma é idempotente
 * (registrada em `schema_migrations`) e roda uma só vez por banco:
 *  1. 003 – Contrato 69/2025 e plano de trabalho (versões das metas) no lugar da demonstração;
 *  2. 004 – competências, profissionais e produção das planilhas do Lote I (Jul/2025 a Mar/2026 e Nov/2026).
 */
export function aplicarCargasIniciais(db: Database.Database) {
  if (aplicarContratoReal(db)) console.log('[carga] Contrato 69/2025 e plano de trabalho carregados.');
  const resumo = aplicarPlanilhasLoteI(db);
  if (resumo) {
    for (const [id, s] of Object.entries(resumo.competencias)) {
      console.log(`[carga] ${id}: ${s.vinculos} vínculos, ${s.celulas} lançamentos semanais (${s.producaoGravada} na soma).`);
    }
    for (const msg of resumo.competenciasIgnoradas) console.warn(`[carga] ignorada – ${msg}`);
    if (resumo.naoImportada.length) {
      console.warn(`[carga] ${resumo.naoImportada.length} linha(s) de produção sem meta correspondente não foram gravadas (veja a auditoria).`);
    }
  }
}

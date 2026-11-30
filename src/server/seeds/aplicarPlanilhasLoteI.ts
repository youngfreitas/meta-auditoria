import type Database from 'better-sqlite3';
import { createRequire } from 'module';
import { modeloParaCompetencia } from '../../domain/planoTrabalho';
import { isCargoAcs } from '../../domain/acs';
import { gerarMetasDaEquipe, gerarMetasDoVinculo } from '../vinculos';

type Db = Database.Database;

export const MIGRACAO_PLANILHAS_ID = '004_planilhas_lote1_jul2025_nov2026';
const CONTRATO_ID = 'contrato-69-2025';
const LOTE_ID = 'lote-1';
const AUTOR = 'Importação das planilhas do Lote I';

/**
 * Dados transcritos das planilhas mensais "LOTE I · Contrato 69/2025 · Metas <mês>" (uma aba por unidade):
 * profissionais (cargo, equipe, carga horária) e a produção semanal já lançada. As metas NÃO vêm da planilha:
 * são geradas pelo modelo do plano de trabalho da competência (mesma regra de "Novo vínculo" e "Copiar").
 */
interface DadosPlanilhas {
  origem: string;
  competencias: {
    ano: number;
    mes: number;
    unidades: {
      aba: string;
      nome: string;
      /** [nome, cargo, equipe, cargaHoraria, [[atividade, [s1, s2, s3, s4], metaDoMês], ...]] — semana vazia = null */
      prof: [string, string, string | null, number, [string, (number | null)[], number | null][]][];
    }[];
  }[];
}

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const chave = (s: string) => semAcento(String(s)).toLowerCase().replace(/\s+/g, ' ').trim();
const slug = (s: string) => chave(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** Cargo do cadastro (nome na planilha → id do cargo no sistema). */
const CARGOS_PLANILHA: Record<string, string> = {
  'agente comunitario de saude': 'cargo-acs',
  'medico': 'cargo-medico-esf',
  'enfermeiro': 'cargo-enfermeiro-esf',
  'cirurgiao-dentista': 'cargo-dentista-esb',
  'tecnico/auxiliar de enfermagem': 'cargo-tec-enf',
  'auxiliar de cirurgiao-dentista': 'cargo-asb',
  'nutricionista': 'cargo-nutricionista',
  'psicologo': 'cargo-psicologo',
  'assistente social': 'cargo-assistente-social',
  'fisioterapeuta': 'cargo-fisioterapeuta',
  'fonoaudiologo': 'cargo-fonoaudiologo',
  'terapeuta ocupacional': 'cargo-terapeuta-ocupacional',
};

/** Cargos que a planilha usa e o plano não prevê: ficam cadastrados, sem metas (nada é inventado). */
const CARGOS_SEM_META: Record<string, { id: string; nome: string }> = {
  'cargo a confirmar': { id: 'cargo-a-confirmar', nome: 'Cargo a confirmar' },
  'assistente administrativo': { id: 'cargo-assistente-administrativo', nome: 'Assistente administrativo' },
  'gerente de servicos de saude': { id: 'cargo-gerente-servicos-saude', nome: 'Gerente de serviços de saúde' },
};

/**
 * Atividade da planilha → atividade do modelo do plano (comparadas sem acento/caixa).
 * Em branco = não há linha equivalente no sistema (a produção não é gravada e vai para o relatório).
 */
const ATIVIDADES: Record<string, string> = {
  'demanda espontanea': 'consulta demanda espontanea',
  'procedimentos de enfermagem': 'procedimento de enfermagem',
  'procedimentos odontologicos': 'procedimentos',
  'demandas da unidade': 'demanda caracteristica da unidade',
  'atribuicao da funcao / producao tecnica': 'atribuicao da funcao',
  // eMulti: o plano tem uma única linha individual, "Atuação eMulti" (sem meta numérica).
  'atendimento compartilhado': 'atuacao emulti',
  'atendimento individual': 'atuacao emulti',
  'apoio matricial, atendimento compartilhado/individual e acoes coletivas': 'atuacao emulti',
};
const canon = (descricao: string) => ATIVIDADES[chave(descricao)] ?? chave(descricao);

export interface ResumoImportacaoPlanilhas {
  competencias: Record<string, { vinculos: number; producaoGravada: number; celulas: number }>;
  competenciasIgnoradas: string[];
  /** Produção da planilha que não tem linha correspondente nas metas do sistema (não gravada). */
  naoImportada: { competencia: string; unidade: string; profissional: string; atividade: string; motivo: string; semanas: (number | null)[] }[];
}

function carregarDados(): DadosPlanilhas {
  const require = createRequire(import.meta.url);
  return require('./planilhas/lote1_jul2025_nov2026.json') as DadosPlanilhas;
}

/**
 * Cria as competências de Jul/2025 a Mar/2026 e Nov/2026 com unidades, equipes, profissionais, vínculos,
 * metas (pelo plano de trabalho) e a produção semanal já preenchida nas planilhas.
 * Idempotente: roda uma única vez (`schema_migrations`). Competência que já tenha vínculos não é tocada.
 * Exige o plano de trabalho real (`aplicarContratoReal`) já carregado.
 */
export function aplicarPlanilhasLoteI(db: Db, dados: DadosPlanilhas = carregarDados()): ResumoImportacaoPlanilhas | null {
  if (db.prepare('SELECT 1 FROM schema_migrations WHERE id = ?').get(MIGRACAO_PLANILHAS_ID)) return null;

  const modelos = db.prepare('SELECT id, vigencia_inicio FROM meta_modelos WHERE contrato_id = ?').all(CONTRATO_ID) as any[];
  if (!db.prepare('SELECT 1 FROM contracts WHERE id = ?').get(CONTRATO_ID) || modelos.length === 0) {
    throw new Error('Plano de trabalho do contrato 69/2025 não carregado: execute aplicarContratoReal antes.');
  }

  const resumo: ResumoImportacaoPlanilhas = { competencias: {}, competenciasIgnoradas: [], naoImportada: [] };

  const insCargo = db.prepare('INSERT OR IGNORE INTO cargos (id, nome, cbo, is_acs) VALUES (?, ?, NULL, 0)');
  const insUnidade = db.prepare(`
    INSERT OR IGNORE INTO units (id, nome, cnes, tipo_servico, situacao, lote_id, servico_plano)
    VALUES (?, ?, NULL, ?, 'ativo', ?, ?)`);
  const insEquipe = db.prepare('INSERT OR IGNORE INTO teams (id, unit_id, nome, codigo_local, ine, tipo) VALUES (?, ?, ?, NULL, NULL, ?)');
  const insProf = db.prepare("INSERT OR IGNORE INTO professionals (id, nome_completo, situacao) VALUES (?, ?, 'ativo')");
  const insVinculo = db.prepare(`
    INSERT INTO vinculos_mensais (id, competencia_id, professional_id, unit_id, team_id, cargo_id, carga_horaria)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const insPop = db.prepare('INSERT OR IGNORE INTO acs_populacao (id, vinculo_id, competencia_id, populacao, updated_by) VALUES (?, ?, ?, NULL, ?)');
  const insProducao = db.prepare(`
    INSERT INTO producoes_semanais (id, competencia_id, vinculo_meta_id, semana, quantidade, updated_by)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(vinculo_meta_id, semana) DO UPDATE SET quantidade = excluded.quantidade, updated_by = excluded.updated_by`);

  db.transaction(() => {
    // Cargos sem meta usados pela planilha (ex.: "Cargo a confirmar").
    for (const c of Object.values(CARGOS_SEM_META)) insCargo.run(c.id, c.nome);
    const cargoExiste = (id: string) => !!db.prepare('SELECT 1 FROM cargos WHERE id = ?').get(id);

    const resolverCargo = (nome: string): string => {
      const k = chave(nome);
      const id = CARGOS_PLANILHA[k] ?? CARGOS_SEM_META[k]?.id;
      if (id && cargoExiste(id)) return id;
      const novo = `cargo-${slug(nome)}`;
      insCargo.run(novo, nome);
      return novo;
    };

    for (const comp of dados.competencias) {
      const compId = `${comp.ano}-${String(comp.mes).padStart(2, '0')}`;
      const compNome = `${MESES[comp.mes - 1]}/${comp.ano}`;

      const existente = db.prepare('SELECT id FROM competencias WHERE id = ?').get(compId);
      if (existente && (db.prepare('SELECT COUNT(*) AS n FROM vinculos_mensais WHERE competencia_id = ?').get(compId) as any).n > 0) {
        resumo.competenciasIgnoradas.push(`${compNome}: já possui vínculos cadastrados`);
        continue;
      }
      if (!existente) {
        const modelo = modeloParaCompetencia(comp.ano, comp.mes, modelos);
        if (!modelo) throw new Error(`Nenhuma versão do plano de trabalho vale para ${compNome}`);
        db.prepare(`
          INSERT INTO competencias (id, nome, ano, mes, estado, contrato_id, meta_versao_id)
          VALUES (?, ?, ?, ?, 'aberta', ?, ?)`).run(compId, compNome, comp.ano, comp.mes, CONTRATO_ID, modelo.id);
      }

      const stats = { vinculos: 0, producaoGravada: 0, celulas: 0 };
      const equipesDaCompetencia = new Set<string>();
      // Produção só pode ser gravada depois de todas as metas existirem.
      const pendentesProducao: { vinculoId: string; cargoId: string; servico: string; unidade: string; profissional: string; linhas: [string, (number | null)[], number | null][] }[] = [];

      for (const un of comp.unidades) {
        const ehEmulti = chave(un.nome).startsWith('emulti');
        const unitId = `unit-${slug(un.aba)}`;
        insUnidade.run(unitId, un.nome, ehEmulti ? 'eMulti' : 'Atenção Básica', LOTE_ID, ehEmulti ? 'EMULTI' : 'APS');

        for (const [nome, cargoNome, equipeTxt, ch, producao] of un.prof) {
          const profId = `prof-${slug(nome)}`;
          insProf.run(profId, nome);

          // "A; SEM EQUIPE" → "A"; só "SEM EQUIPE" → sem equipe.
          const nomeEquipe = (equipeTxt || '').split(';').map((t) => t.trim()).find((t) => t && chave(t) !== 'sem equipe') || null;
          let teamId: string | null = null;
          if (nomeEquipe) {
            teamId = `team-${slug(un.aba)}-${slug(nomeEquipe)}`;
            const tipo = ehEmulti ? 'eMulti' : chave(nomeEquipe).startsWith('esb') ? 'ESB' : 'ESF';
            insEquipe.run(teamId, unitId, nomeEquipe, tipo);
          }

          const cargoId = resolverCargo(cargoNome);
          const vinculoId = `vinc-${profId}-${compId}-${slug(un.aba)}`;
          insVinculo.run(vinculoId, compId, profId, unitId, teamId, cargoId, ch);
          const cbo = (db.prepare('SELECT cbo FROM cargos WHERE id = ?').get(cargoId) as any)?.cbo;
          if (isCargoAcs(cbo)) insPop.run(`pop-${vinculoId}`, vinculoId, compId, AUTOR); // população não informada (null)

          gerarMetasDoVinculo(vinculoId, compId, cargoId);
          if (teamId && ehEmulti) equipesDaCompetencia.add(teamId);
          stats.vinculos++;
          if (producao.length) pendentesProducao.push({ vinculoId, cargoId, servico: ehEmulti ? 'EMULTI' : 'APS', unidade: un.nome, profissional: nome, linhas: producao });
        }
      }
      for (const teamId of equipesDaCompetencia) gerarMetasDaEquipe(teamId, compId);

      // Produção semanal: cada linha da planilha cai na meta do vínculo com a mesma atividade.
      const modeloId = (db.prepare('SELECT meta_versao_id FROM competencias WHERE id = ?').get(compId) as any).meta_versao_id as string;
      const metasDoVinculo = db.prepare('SELECT id, descricao_atividade FROM vinculo_metas WHERE vinculo_id = ?');
      const itensDoCargo = db.prepare(`SELECT * FROM meta_modelo_itens WHERE modelo_id = ? AND cargo_id = ? AND natureza = 'individual' AND (servico IS NULL OR servico = ?)`);
      const itensDeEquipe = db.prepare(`SELECT * FROM meta_modelo_itens WHERE modelo_id = ? AND natureza = 'equipe' AND LOWER(COALESCE(tipo_equipe, '')) = 'emulti'`);
      const insMetaPessoa = db.prepare(`
        INSERT OR IGNORE INTO vinculo_metas (id, competencia_id, vinculo_id, team_id, meta_modelo_item_id, descricao_atividade, periodicidade,
          quantidade_referencia, meta_mensal, meta_mensal_ajustada_motivo, is_total_resumo, ordem)
        VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 0, ?)`);
      const MOTIVO_CH = 'Meta da planilha (carga horária sem modelo no plano de trabalho)';
      const MOTIVO_EQUIPE = 'Meta de equipe lançada por pessoa, como na planilha';

      for (const p of pendentesProducao) {
        const metas = (metasDoVinculo.all(p.vinculoId) as any[]).map((m) => ({ id: m.id as string, canon: canon(m.descricao_atividade) }));
        const somaPorMeta = new Map<string, (number | null)[]>();
        for (const [atividade, semanas, metaPlanilha] of p.linhas) {
          let meta = metas.find((m) => m.canon === canon(atividade));
          if (!meta) {
            // Sem linha no modelo para este vínculo: cria a meta do vínculo a partir do item de mesmo cargo/atividade
            // (carga horária diferente) ou da meta de equipe eMulti, com a meta do mês que está na planilha.
            const equipe = chave(atividade) === 'reuniao por equipe (mensal)';
            const itens = (equipe ? itensDeEquipe.all(modeloId) : itensDoCargo.all(modeloId, p.cargoId, p.servico)) as any[];
            const item = itens.find((it) => canon(it.descricao_atividade) === (equipe ? canon('Reunião por equipe') : canon(atividade)));
            if (item) {
              const id = `vm-${p.vinculoId}-${item.id}`;
              insMetaPessoa.run(id, compId, p.vinculoId, item.id, item.descricao_atividade, item.periodicidade,
                item.quantidade_referencia, metaPlanilha ?? 0, equipe ? MOTIVO_EQUIPE : MOTIVO_CH, item.ordem);
              meta = { id, canon: canon(atividade) };
              metas.push(meta);
            }
          }
          if (!meta) {
            resumo.naoImportada.push({ competencia: compNome, unidade: p.unidade, profissional: p.profissional, atividade,
              motivo: 'o plano de trabalho não prevê esta atividade para o cargo do vínculo', semanas });
            continue;
          }
          const acc = somaPorMeta.get(meta.id) ?? [null, null, null, null];
          semanas.forEach((v, i) => { if (v !== null) acc[i] = (acc[i] ?? 0) + v; }); // várias linhas → mesma meta: soma
          somaPorMeta.set(meta.id, acc);
        }
        for (const [metaId, semanas] of somaPorMeta) {
          semanas.forEach((q, i) => {
            if (q === null) return;
            insProducao.run(`prod-${metaId}-s${i + 1}`, compId, metaId, i + 1, q, AUTOR);
            stats.producaoGravada += q;
            stats.celulas++;
          });
        }
      }
      resumo.competencias[compId] = stats;
    }

    // Meses sem planilha (Abr–Out/2026): competências vazias, prontas para receber vínculos (ex.: "Copiar" de Mar/2026).
    for (let mes = 4; mes <= 10; mes++) {
      const compId = `2026-${String(mes).padStart(2, '0')}`;
      if (db.prepare('SELECT 1 FROM competencias WHERE id = ?').get(compId)) continue;
      const modelo = modeloParaCompetencia(2026, mes, modelos);
      if (!modelo) continue;
      db.prepare(`
        INSERT INTO competencias (id, nome, ano, mes, estado, contrato_id, meta_versao_id)
        VALUES (?, ?, 2026, ?, 'aberta', ?, ?)`).run(compId, `${MESES[mes - 1]}/2026`, mes, CONTRATO_ID, modelo.id);
      resumo.competencias[compId] = { vinculos: 0, producaoGravada: 0, celulas: 0 };
    }

    db.prepare(`
      INSERT INTO audit_logs (id, user_id, user_nome, acao, entidade, entidade_id, valor_anterior, valor_novo, justificativa)
      VALUES (?, 'sistema', 'Sistema', 'CARGA_PLANILHAS_LOTE_I', 'COMPETENCIA', ?, NULL, ?, ?)`)
      .run(`log-${MIGRACAO_PLANILHAS_ID}`, MIGRACAO_PLANILHAS_ID, JSON.stringify(resumo.competencias), `Competências, profissionais e produção das planilhas do Lote I. ${dados.origem}`);
    db.prepare('INSERT INTO schema_migrations (id) VALUES (?)').run(MIGRACAO_PLANILHAS_ID);
  })();

  return resumo;
}

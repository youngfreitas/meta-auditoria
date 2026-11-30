import { Inconsistencia, InconsistenciasResumo } from '../types';

export interface DiagnosticInput {
  competenciaId: string;
  competenciaNome: string;
  competenciaEstado: string;
  contracts: Array<{
    id: string;
    titulo: string;
    numero_processo: string;
    vigencia_inicio: string;
    vigencia_fim: string;
    status_vigencia?: string;
    termo_referencia?: any;
    aditivos?: any[];
    apostilamentos?: any[];
    meta_itens?: any[];
  }>;
  units: Array<{
    id: string;
    nome: string;
    tipo_servico: string;
    cnes?: string | null;
    situacao: string;
  }>;
  cargos: Array<{
    id: string;
    nome: string;
    cbo?: string | null;
    is_acs: number;
  }>;
  professionals: Array<{
    id: string;
    nome_completo: string;
    situacao: string;
  }>;
  vinculos: Array<{
    id: string;
    competencia_id: string;
    professional_id: string;
    unit_id: string;
    cargo_id: string;
    carga_horaria: number;
    data_entrada?: string | null;
    data_saida?: string | null;
    team_id?: string | null;
  }>;
  /** Equipes (para nomear o alerta de profissional em duas equipes). */
  teams?: Array<{ id: string; nome: string }>;
  acsPopulacoes: Record<string, number | null | undefined>; // vinculo_id -> populacao
  vinculoMetas: Array<{
    id: string;
    competencia_id: string;
    vinculo_id?: string | null;
    meta_modelo_item_id: string;
    descricao_atividade: string;
    quantidade_referencia: number | null;
    meta_mensal: number;
    meta_mensal_ajustada_motivo?: string | null;
    is_total_resumo: number;
  }>;
  /** Quantidade de semanas da competência (padrão 4). */
  totalSemanas?: number;
  producoes: Record<string, Record<number, number | null>>; // vinculo_meta_id -> { 1: val, 2: val, ... }
  currentDate?: string;
}

export function diagnoseInconsistencies(input: DiagnosticInput): InconsistenciasResumo {
  const itens: Inconsistencia[] = [];
  const now = input.currentDate ? new Date(input.currentDate) : new Date();

  const activeContract = input.contracts[0] || null;
  const contractMetaCargoIds = new Set<string>();
  const contractMetaItemIds = new Set<string>();

  if (activeContract?.meta_itens) {
    for (const item of activeContract.meta_itens) {
      contractMetaItemIds.add(item.id);
      if (item.cargo_id) contractMetaCargoIds.add(item.cargo_id);
    }
  }

  const profMap = new Map(input.professionals.map((p) => [p.id, p]));
  const unitMap = new Map(input.units.map((u) => [u.id, u]));
  const cargoMap = new Map(input.cargos.map((c) => [c.id, c]));

  // ==========================================
  // 1. CHECAGEM DE VÍNCULOS
  // ==========================================
  const workloadByProf: Record<string, number> = {};
  const activeVinculosThisComp = input.vinculos.filter((v) => v.competencia_id === input.competenciaId);

  for (const v of activeVinculosThisComp) {
    workloadByProf[v.professional_id] = (workloadByProf[v.professional_id] || 0) + (v.carga_horaria || 0);

    const prof = profMap.get(v.professional_id);
    const unit = unitMap.get(v.unit_id);
    const cargo = cargoMap.get(v.cargo_id);

    // 1.1 Profissional inativo em vínculo ativo
    if (prof && prof.situacao === 'inativo') {
      itens.push({
        id: `inc-vinc-prof-inativo-${v.id}`,
        categoria: 'vinculos',
        severidade: 'critica',
        titulo: 'Vínculo ativo de profissional inativado',
        descricao: `O profissional "${prof.nome_completo}" está com situação "inativo" no cadastro geral da rede, porém possui vínculo ativo na unidade "${unit?.nome || 'Não identificada'}".`,
        impacto_fluxo: 'Pode gerar inconsistência contábil, tentativa indevida de repasse de pagamento e lançamento de produção de profissional desligado.',
        entidade_tipo: 'vinculo',
        entidade_id: v.id,
        entidade_nome: prof.nome_completo,
        unidade_nome: unit?.nome,
        acao_sugerida: 'Reative o profissional ou encerre o vínculo na competência ativa.',
        link_acao: { tab: 'cadastros', subtab: 'profissionais', filtro: prof.nome_completo },
      });
    }

    // 1.3 ACS sem população cadastrada / adscrita informada
    if (cargo && cargo.is_acs === 1) {
      const pop = input.acsPopulacoes[v.id];
      if (pop === null || pop === undefined) {
        itens.push({
          id: `inc-acs-sem-pop-${v.id}`,
          categoria: 'vinculos',
          severidade: 'alta',
          titulo: 'ACS sem população adscrita informada',
          descricao: `O Agente Comunitário de Saúde "${prof?.nome_completo || v.professional_id}" na unidade "${unit?.nome || 'Unidade'}" está com a população adscrita pendente de informação.`,
          impacto_fluxo: 'Deixa a cobertura territorial em aberto e impede o monitoramento do índice de visitas por habitante adscrito exigido pelo Ministério da Saúde.',
          entidade_tipo: 'vinculo',
          entidade_id: v.id,
          entidade_nome: prof?.nome_completo || v.professional_id,
          unidade_nome: unit?.nome,
          acao_sugerida: 'Informe a população adscrita no card do ACS (ou confirme explicitamente "0" caso a microárea esteja temporariamente desabitada).',
          link_acao: { tab: 'acompanhamento', filtro: prof?.nome_completo },
        });
      }
    }

    // 1.4 Cargo do vínculo sem NENHUMA meta pactuada no Contrato/Aditivo
    // Conforme instrução expressa: NUNCA inventar metas; se o cargo não tem metas pactuadas no contrato, isto é apontado com precisão!
    const metasDesteVinculo = input.vinculoMetas.filter((vm) => vm.vinculo_id === v.id);
    if (metasDesteVinculo.length === 0) {
      itens.push({
        id: `inc-vinc-sem-metas-contrato-${v.id}`,
        categoria: 'metas',
        severidade: 'critica',
        titulo: 'Vínculo ativo sem metas previstas no Contrato ou Termos Aditivos',
        descricao: `O profissional "${prof?.nome_completo || v.professional_id}" atua como "${cargo?.nome || 'Cargo'}" (${v.carga_horaria}h) na unidade "${unit?.nome || 'Unidade'}", porém o Contrato ativo não possui metas físicas pactuadas para este cargo no seu Plano de Trabalho, Termo de Referência ou Aditivos.`,
        impacto_fluxo: 'O profissional não pode ter produção mensurada contra metas contratuais e a produtividade não será pontuada no fechamento quadrimestral da OSS.',
        entidade_tipo: 'vinculo',
        entidade_id: v.id,
        entidade_nome: `${prof?.nome_completo || v.professional_id} (${cargo?.nome})`,
        unidade_nome: unit?.nome,
        acao_sugerida: 'Cadastre as metas deste cargo no Plano de Trabalho / Aditivos do Contrato ou ajuste a vinculação caso o cargo tenha sido selecionado incorretamente.',
        link_acao: { tab: 'contratos', subtab: 'metas' },
      });
    }
  }

  // 1.4 Profissional em duas ou mais equipes diferentes na mesma competência (dado antigo; a regra atual impede)
  const equipePorId = new Map((input.teams ?? []).map((t) => [t.id, t.nome]));
  const equipesPorProf = new Map<string, Set<string>>();
  for (const v of input.vinculos) {
    if (!v.team_id) continue;
    if (!equipesPorProf.has(v.professional_id)) equipesPorProf.set(v.professional_id, new Set());
    equipesPorProf.get(v.professional_id)!.add(v.team_id);
  }
  for (const [profId, equipes] of equipesPorProf) {
    if (equipes.size < 2) continue;
    const prof = profMap.get(profId);
    const nomes = [...equipes].map((t) => equipePorId.get(t) ?? t).join(', ');
    itens.push({
      id: `inc-duas-equipes-${profId}`,
      categoria: 'equipes',
      severidade: 'alta',
      titulo: 'Profissional em mais de uma equipe na mesma competência',
      descricao: `O profissional "${prof?.nome_completo || profId}" está em ${equipes.size} equipes diferentes: ${nomes}.`,
      impacto_fluxo: 'Cada profissional deve compor uma única equipe por competência; a duplicidade distorce a composição e a exportação das equipes.',
      entidade_tipo: 'profissional',
      entidade_id: profId,
      entidade_nome: prof?.nome_completo || profId,
      acao_sugerida: 'Deixe o profissional em apenas uma equipe (Equipes › Profissionais).',
      link_acao: { tab: 'cadastros', subtab: 'equipes' },
    });
  }

  // 1.5 Sobrecarga de carga horária semanal (> 60h)
  for (const [profId, totalCh] of Object.entries(workloadByProf)) {
    if (totalCh > 60) {
      const prof = profMap.get(profId);
      itens.push({
        id: `inc-sobrecarga-ch-${profId}`,
        categoria: 'vinculos',
        severidade: 'critica',
        titulo: 'Profissional com sobrecarga de carga horária semanal (> 60h)',
        descricao: `O profissional "${prof?.nome_completo || profId}" acumula ${totalCh} horas semanais entre seus vínculos na competência ativa.`,
        impacto_fluxo: 'Descumpre o limite de compatibilidade de horários do CNES e do Tribunal de Contas, gerando risco de glosa e impedimento de homologação das equipes.',
        entidade_tipo: 'profissional',
        entidade_id: profId,
        entidade_nome: prof?.nome_completo || profId,
        acao_sugerida: 'Ajuste a carga horária dos vínculos do profissional para no máximo 60h semanais somadas.',
        link_acao: { tab: 'acompanhamento', filtro: prof?.nome_completo },
      });
    } else if (totalCh <= 0) {
      const prof = profMap.get(profId);
      itens.push({
        id: `inc-ch-zerada-${profId}`,
        categoria: 'vinculos',
        severidade: 'alta',
        titulo: 'Profissional com carga horária zerada',
        descricao: `O profissional "${prof?.nome_completo || profId}" possui vínculo ativo com 0 horas semanais.`,
        impacto_fluxo: 'Impede o cálculo proporcional de metas e a alocação correta de agenda.',
        entidade_tipo: 'profissional',
        entidade_id: profId,
        entidade_nome: prof?.nome_completo || profId,
        acao_sugerida: 'Informe a carga horária contratual válida (ex: 20h, 30h ou 40h).',
        link_acao: { tab: 'acompanhamento', filtro: prof?.nome_completo },
      });
    }
  }

  // ==========================================
  // 2. CHECAGEM DE METAS E PRODUÇÃO
  // ==========================================
  // 2.1 Metas pactuadas no Contrato que não possuem nenhum profissional para executá-las
  if (activeContract?.meta_itens) {
    const assignedMetaModelItemIds = new Set(input.vinculoMetas.map((vm) => vm.meta_modelo_item_id));
    for (const item of activeContract.meta_itens) {
      if (item.is_total_resumo === 1) continue;
      if (!assignedMetaModelItemIds.has(item.id)) {
        const cargo = item.cargo_id ? cargoMap.get(item.cargo_id) : null;
        itens.push({
          id: `inc-meta-orfa-${item.id}`,
          categoria: 'metas',
          severidade: 'media',
          titulo: 'Meta contratual sem executor vinculado na competência',
          descricao: `A atividade pactuada "${item.descricao_atividade}" (${item.periodicidade}, ref: ${item.quantidade_referencia ?? '-'}) para o cargo/equipe "${cargo?.nome || item.tipo_equipe || 'Geral'}" não está atribuída a nenhum profissional ou equipe neste mês.`,
          impacto_fluxo: 'Risco de zeramento de indicador contratual no relatório de prestação de contas quadrimestral da Secretaria de Saúde.',
          entidade_tipo: 'meta',
          entidade_id: item.id,
          entidade_nome: item.descricao_atividade,
          acao_sugerida: 'Vincule um profissional com este cargo à rede ou verifique se a meta foi suprimida por Termo Aditivo.',
          link_acao: { tab: 'contratos', subtab: 'metas' },
        });
      }
    }
  }

  // 2.2 Metas com lançamentos pendentes se competência estiver encerrada ou em preparacao
  for (const vm of input.vinculoMetas) {
    if (vm.is_total_resumo === 1) continue;
    const prods = input.producoes[vm.id] || {};
    const totalSemanas = input.totalSemanas ?? 4;
    const weeksRecorded = Array.from({ length: totalSemanas }, (_, i) => i + 1).filter((s) => prods[s] !== null && prods[s] !== undefined).length;

    if (input.competenciaEstado === 'encerrada' && weeksRecorded < totalSemanas && vm.meta_mensal > 0) {
      itens.push({
        id: `inc-meta-incompleta-${vm.id}`,
        categoria: 'metas',
        severidade: 'alta',
        titulo: 'Competência encerrada com semanas de produção em branco',
        descricao: `A atividade "${vm.descricao_atividade}" possui apenas ${weeksRecorded} de ${totalSemanas} semanas preenchidas na competência encerrada.`,
        impacto_fluxo: 'Semanas vazias em competências encerradas geram falso cumprimento ou pendência na emissão do espelho de produção oficial.',
        entidade_tipo: 'meta',
        entidade_id: vm.id,
        entidade_nome: vm.descricao_atividade,
        acao_sugerida: 'Reabra a competência com justificativa formal para auditar e preencher os lançamentos faltantes.',
        link_acao: { tab: 'acompanhamento' },
      });
    }
  }

  // ==========================================
  // 4. CHECAGEM DE CARGOS
  // ==========================================
  for (const cargo of input.cargos) {
    // 4.1 Cargo sem CBO
    if (!cargo.cbo || cargo.cbo.trim().length === 0) {
      itens.push({
        id: `inc-cargo-sem-cbo-${cargo.id}`,
        categoria: 'cargos',
        severidade: 'media',
        titulo: 'Cargo cadastrado sem código CBO',
        descricao: `O cargo "${cargo.nome}" não possui o código CBO (Classificação Brasileira de Ocupações) cadastrado.`,
        impacto_fluxo: 'Impossibilita a correta validação de competências no BPA/RAAS e na folha espelho de prestação de contas.',
        entidade_tipo: 'cargo',
        entidade_id: cargo.id,
        entidade_nome: cargo.nome,
        acao_sugerida: 'Preencha o CBO correspondente de 6 dígitos no cadastro de cargos.',
        link_acao: { tab: 'cadastros', subtab: 'cargos' },
      });
    }

    // 4.2 Cargo sem nenhum profissional vinculado na rede
    const hasVinculos = activeVinculosThisComp.some((v) => v.cargo_id === cargo.id);
    if (!hasVinculos) {
      itens.push({
        id: `inc-cargo-sem-vinculos-${cargo.id}`,
        categoria: 'cargos',
        severidade: 'informativa',
        titulo: 'Cargo sem profissionais vinculados na competência',
        descricao: `O cargo "${cargo.nome}" está cadastrado na rede, mas não possui nenhum profissional em exercício neste mês.`,
        impacto_fluxo: 'Informativo: verifique se é um cargo vago ou se a equipe ainda será contratada pela entidade.',
        entidade_tipo: 'cargo',
        entidade_id: cargo.id,
        entidade_nome: cargo.nome,
        acao_sugerida: 'Vincule profissionais caso o cargo deva operar nesta competência.',
        link_acao: { tab: 'cadastros', subtab: 'cargos' },
      });
    }
  }

  // ==========================================
  // 5. CHECAGEM DE CONTRATOS, TR E ADITIVOS
  // ==========================================
  for (const contract of input.contracts) {
    const vigFim = new Date(contract.vigencia_fim);
    const diffDays = Math.ceil((vigFim.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    // 5.1 Vigência vencida
    if (diffDays < 0 && contract.status_vigencia !== 'encerrado') {
      itens.push({
        id: `inc-contrato-vencido-${contract.id}`,
        categoria: 'contratos',
        severidade: 'critica',
        titulo: 'Contrato com vigência expirada',
        descricao: `O contrato "${contract.titulo}" expirou em ${vigFim.toLocaleDateString('pt-BR')} (há ${Math.abs(diffDays)} dias).`,
        impacto_fluxo: 'Execução de despesa pública e prestação de serviço sem cobertura contratual vigente contraria a Lei 14.133/2021.',
        entidade_tipo: 'contrato',
        entidade_id: contract.id,
        entidade_nome: contract.titulo,
        acao_sugerida: 'Cadastre um Termo Aditivo de Prorrogação de Vigência ou formalize o encerramento.',
        link_acao: { tab: 'contratos', subtab: 'aditivos' },
      });
    }
    // 5.2 Vigência próxima do fim (< 60 dias)
    else if (diffDays >= 0 && diffDays <= 60 && contract.status_vigencia === 'vigente') {
      itens.push({
        id: `inc-contrato-vencendo-${contract.id}`,
        categoria: 'contratos',
        severidade: 'alta',
        titulo: 'Contrato próximo do término de vigência (< 60 dias)',
        descricao: `O contrato "${contract.titulo}" vencerá em ${diffDays} dias (${vigFim.toLocaleDateString('pt-BR')}).`,
        impacto_fluxo: 'Exige providências tempestivas para celebração de termo aditivo ou nova licitação/chamamento público para evitar descontinuidade dos serviços de saúde.',
        entidade_tipo: 'contrato',
        entidade_id: contract.id,
        entidade_nome: contract.titulo,
        acao_sugerida: 'Inicie a tramitação do Termo Aditivo de Prorrogação na aba Contratos e Convênios.',
        link_acao: { tab: 'contratos', subtab: 'aditivos' },
      });
    }

    // 5.3 Contrato sem Termo de Referência
    if (!contract.termo_referencia) {
      itens.push({
        id: `inc-contrato-sem-tr-${contract.id}`,
        categoria: 'contratos',
        severidade: 'alta',
        titulo: 'Contrato sem Termo de Referência (TR) registrado',
        descricao: `O contrato "${contract.titulo}" não possui registro do Termo de Referência com objeto detalhado, diretrizes e matriz de riscos.`,
        impacto_fluxo: 'Descumpre os requisitos de transparência e padronização da gestão pública de saúde (Art. 18 Lei 14.133/2021).',
        entidade_tipo: 'contrato',
        entidade_id: contract.id,
        entidade_nome: contract.titulo,
        acao_sugerida: 'Cadastre o Termo de Referência na aba Contratos e Convênios.',
        link_acao: { tab: 'contratos', subtab: 'tr' },
      });
    }

    // 5.4 Aditivos sem parecer jurídico
    if (contract.aditivos && contract.aditivos.length > 0) {
      for (const aditivo of contract.aditivos) {
        if (!aditivo.parecer_juridico || aditivo.parecer_juridico.trim().length === 0) {
          itens.push({
            id: `inc-aditivo-sem-parecer-${aditivo.id}`,
            categoria: 'contratos',
            severidade: 'media',
            titulo: `Termo Aditivo sem Parecer Jurídico (${aditivo.numero})`,
            descricao: `O termo aditivo "${aditivo.numero}" do contrato "${contract.titulo}" não tem o número do parecer da Procuradoria informado.`,
            impacto_fluxo: 'Documento incompleto para fins de auditoria do Tribunal de Contas do Estado (TCE).',
            entidade_tipo: 'contrato',
            entidade_id: aditivo.id,
            entidade_nome: aditivo.numero,
            acao_sugerida: 'Informe o número do parecer jurídico no termo aditivo.',
            link_acao: { tab: 'contratos', subtab: 'aditivos' },
          });
        }
      }
    }
  }

  // Resumo estatístico
  const resumo: InconsistenciasResumo = {
    total: itens.length,
    criticas: itens.filter((i) => i.severidade === 'critica').length,
    altas: itens.filter((i) => i.severidade === 'alta').length,
    medias: itens.filter((i) => i.severidade === 'media').length,
    informativas: itens.filter((i) => i.severidade === 'informativa').length,
    por_categoria: {
      vinculos: itens.filter((i) => i.categoria === 'vinculos').length,
      metas: itens.filter((i) => i.categoria === 'metas').length,
      cargos: itens.filter((i) => i.categoria === 'cargos').length,
      equipes: itens.filter((i) => i.categoria === 'equipes').length,
      contratos: itens.filter((i) => i.categoria === 'contratos').length,
    },
    itens,
  };

  return resumo;
}

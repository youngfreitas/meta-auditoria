import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnoseInconsistencies, DiagnosticInput } from './inconsistencies';

test('1. Detecta profissional com sobrecarga de carga horária (> 60h)', () => {
  const input: DiagnosticInput = {
    competenciaId: '2026-01',
    competenciaNome: 'Janeiro/2026',
    competenciaEstado: 'aberta',
    contracts: [],
    units: [{ id: 'u1', nome: 'UBS Centro', tipo_servico: 'Atenção Básica', situacao: 'ativo' }],
    cargos: [{ id: 'c1', nome: 'Médico', cbo: '225142', is_acs: 0 }],
    professionals: [{ id: 'p1', nome_completo: 'Dr. Roberto', situacao: 'ativo' }],
    vinculos: [
      { id: 'v1', competencia_id: '2026-01', professional_id: 'p1', unit_id: 'u1', cargo_id: 'c1', carga_horaria: 40 },
      { id: 'v2', competencia_id: '2026-01', professional_id: 'p1', unit_id: 'u1', cargo_id: 'c1', carga_horaria: 30 },
    ],
    acsPopulacoes: {},
    vinculoMetas: [
      { id: 'vm1', competencia_id: '2026-01', vinculo_id: 'v1', meta_modelo_item_id: 'm1', descricao_atividade: 'Consultas', quantidade_referencia: 80, meta_mensal: 320, is_total_resumo: 0 },
      { id: 'vm2', competencia_id: '2026-01', vinculo_id: 'v2', meta_modelo_item_id: 'm1', descricao_atividade: 'Consultas', quantidade_referencia: 60, meta_mensal: 240, is_total_resumo: 0 },
    ],
    producoes: {},
  };

  const res = diagnoseInconsistencies(input);
  const sobrecarga = res.itens.find((i) => i.id.startsWith('inc-sobrecarga-ch-'));
  assert.ok(sobrecarga, 'Deve identificar sobrecarga horária');
  assert.equal(sobrecarga?.severidade, 'critica');
  assert.match(sobrecarga?.descricao || '', /70 horas/);
});

test('2. Detecta ACS sem população adscrita informada', () => {
  const input: DiagnosticInput = {
    competenciaId: '2026-01',
    competenciaNome: 'Janeiro/2026',
    competenciaEstado: 'aberta',
    contracts: [],
    units: [{ id: 'u1', nome: 'UBS Perequê', tipo_servico: 'Atenção Básica', situacao: 'ativo' }],
    cargos: [{ id: 'c-acs', nome: 'Agente Comunitário de Saúde', cbo: '515105', is_acs: 1 }],
    professionals: [{ id: 'p-acs', nome_completo: 'Luciana Santos', situacao: 'ativo' }],
    vinculos: [
      { id: 'v-acs', competencia_id: '2026-01', professional_id: 'p-acs', unit_id: 'u1', cargo_id: 'c-acs', carga_horaria: 40 },
    ],
    acsPopulacoes: { 'v-acs': null }, // não informada
    vinculoMetas: [
      { id: 'vm-acs', competencia_id: '2026-01', vinculo_id: 'v-acs', meta_modelo_item_id: 'm-acs', descricao_atividade: 'Visitas', quantidade_referencia: 40, meta_mensal: 160, is_total_resumo: 0 },
    ],
    producoes: {},
  };

  const res = diagnoseInconsistencies(input);
  const acsPend = res.itens.find((i) => i.id === 'inc-acs-sem-pop-v-acs');
  assert.ok(acsPend, 'Deve identificar pendência de população no ACS');
  assert.equal(acsPend?.categoria, 'vinculos');
});

test('3. Detecta vínculo em cargo sem meta contratual prevista no Contrato', () => {
  const input: DiagnosticInput = {
    competenciaId: '2026-01',
    competenciaNome: 'Janeiro/2026',
    competenciaEstado: 'aberta',
    contracts: [
      {
        id: 'c-69',
        titulo: 'Contrato 69/2025',
        numero_processo: 'Proc. 142/2025',
        vigencia_inicio: '2025-01-01',
        vigencia_fim: '2027-12-31',
        meta_itens: [], // Contrato sem metas para este cargo!
      },
    ],
    units: [{ id: 'u-cem', nome: 'CEM', tipo_servico: 'Especializada', situacao: 'ativo' }],
    cargos: [{ id: 'c-cardio', nome: 'Médico Cardiologista', cbo: '225120', is_acs: 0 }],
    professionals: [{ id: 'p-fernanda', nome_completo: 'Dra. Fernanda Lins', situacao: 'ativo' }],
    vinculos: [
      { id: 'v-fernanda-cem', competencia_id: '2026-01', professional_id: 'p-fernanda', unit_id: 'u-cem', cargo_id: 'c-cardio', carga_horaria: 20 },
    ],
    acsPopulacoes: {},
    vinculoMetas: [], // Nenhuma meta gerada pois não existe no contrato!
    producoes: {},
  };

  const res = diagnoseInconsistencies(input);
  const semMeta = res.itens.find((i) => i.id === 'inc-vinc-sem-metas-contrato-v-fernanda-cem');
  assert.ok(semMeta, 'Deve apontar que o vínculo não possui metas previstas no contrato');
  assert.equal(semMeta?.severidade, 'critica');
  assert.match(semMeta?.descricao || '', /não possui metas físicas pactuadas/);
});

test('5. Detecta contrato vencido e contrato próximo do vencimento', () => {
  const input: DiagnosticInput = {
    competenciaId: '2026-01',
    competenciaNome: 'Janeiro/2026',
    competenciaEstado: 'aberta',
    contracts: [
      {
        id: 'c-vencido',
        titulo: 'Contrato Antigo de Manutenção',
        numero_processo: 'Proc. 01/2024',
        vigencia_inicio: '2024-01-01',
        vigencia_fim: '2025-12-31',
        status_vigencia: 'vigente',
      },
      {
        id: 'c-vencendo',
        titulo: 'Contrato Prestes a Vencer',
        numero_processo: 'Proc. 99/2025',
        vigencia_inicio: '2025-01-01',
        vigencia_fim: '2026-02-15', // < 60 dias de Jan/2026
        status_vigencia: 'vigente',
      },
    ],
    units: [],
    cargos: [],
    professionals: [],
    vinculos: [],
    acsPopulacoes: {},
    vinculoMetas: [],
    producoes: {},
    currentDate: '2026-01-10T12:00:00Z',
  };

  const res = diagnoseInconsistencies(input);
  const vencido = res.itens.find((i) => i.id === 'inc-contrato-vencido-c-vencido');
  const vencendo = res.itens.find((i) => i.id === 'inc-contrato-vencendo-c-vencendo');
  assert.ok(vencido, 'Deve detectar contrato vencido');
  assert.ok(vencendo, 'Deve detectar contrato vencendo em menos de 60 dias');
});

test('Detecta profissional em duas equipes na mesma competência (categoria equipes)', () => {
  const input: DiagnosticInput = {
    competenciaId: '2026-03',
    competenciaNome: 'Março/2026',
    competenciaEstado: 'aberta',
    contracts: [],
    units: [{ id: 'u1', nome: 'UBS Cícero Gomes', tipo_servico: 'Atenção Básica', situacao: 'ativo' }],
    cargos: [{ id: 'c1', nome: 'Enfermeiro', cbo: '223505', is_acs: 0 }],
    professionals: [{ id: 'p1', nome_completo: 'Ana', situacao: 'ativo' }, { id: 'p2', nome_completo: 'Bia', situacao: 'ativo' }],
    teams: [{ id: 't1', nome: 'Cícero Gomes' }, { id: 't2', nome: 'Sumaré' }],
    vinculos: [
      { id: 'v1', competencia_id: '2026-03', professional_id: 'p1', unit_id: 'u1', cargo_id: 'c1', carga_horaria: 20, team_id: 't1' },
      { id: 'v2', competencia_id: '2026-03', professional_id: 'p1', unit_id: 'u1', cargo_id: 'c1', carga_horaria: 20, team_id: 't2' },
      { id: 'v3', competencia_id: '2026-03', professional_id: 'p2', unit_id: 'u1', cargo_id: 'c1', carga_horaria: 20, team_id: 't1' },
    ],
    acsPopulacoes: {},
    vinculoMetas: [],
    producoes: {},
  };
  const res = diagnoseInconsistencies(input);
  const dup = res.itens.filter((i) => i.categoria === 'equipes');
  assert.equal(dup.length, 1, 'só Ana está em duas equipes');
  assert.equal(dup[0].entidade_id, 'p1');
  assert.match(dup[0].descricao, /Cícero Gomes, Sumaré/);
  assert.equal(dup[0].link_acao?.subtab, 'equipes');
  assert.equal(res.por_categoria.equipes, 1);
});

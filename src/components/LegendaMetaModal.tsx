import { calculateMonthlyTarget, calculateRedistributionN } from '../domain/redistribution';
import { periodoEncerrado, situacaoAtividade, ROTULO_SITUACAO, type SituacaoAtividade } from '../domain/situacao';
import type { AtividadeCalculada } from '../types';
import { Button, Modal } from '../ui';

interface Props {
  atividade: AtividadeCalculada;
  semanas: { numero: number; data_inicio: string; data_fim: string }[];
  situacao: SituacaoAtividade;
  onClose: () => void;
}

const numero = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('pt-BR'));
const diaMes = (data: string) => data.split('-').slice(1).reverse().join('/');

/** Explica uma meta específica: origem, cálculo, divisão por semana e o que cada campo do bloco mostra. */
export function LegendaMetaModal({ atividade: a, semanas, situacao, onClose }: Props) {
  const n = a.semanas.length;
  const temMeta = situacao !== 'sem_meta';
  const resumo = a.is_total_resumo === 1;
  const semanal = a.periodicidade === 'semanal';
  const calculada = calculateMonthlyTarget(a.quantidade_referencia, a.periodicidade);
  const ajustada = Boolean(a.meta_mensal_ajustada_motivo);
  const unidade = a.origem_unidade ? ` ${a.origem_unidade}` : '';
  const inicial = calculateRedistributionN(a.meta_mensal, Array(n).fill(null)).semanas.map((s) => s.meta);
  const hoje = new Date().toLocaleDateString('sv-SE');

  // Refaz o saldo semana a semana para mostrar a conta de cada meta.
  let saldo = a.meta_mensal;
  const linhas = a.semanas.map((s, i) => {
    const periodo = semanas.find((w) => w.numero === s.numero);
    const restantes = n - i;
    const conta = `${numero(Math.max(saldo, 0))} ÷ ${restantes} = ${numero(s.meta)}`;
    saldo -= s.producao ?? s.meta ?? 0;
    const estado = !((s.meta ?? 0) > 0) ? null : situacaoAtividade({
      metaMensal: s.meta!, quantidadeReferencia: a.quantidade_referencia,
      producaoMensal: Number(s.producao ?? 0), encerrado: situacao === 'nao_atingida' || periodoEncerrado(periodo?.data_fim, hoje),
    });
    return { numero: s.numero, periodo, conta, producao: s.producao, estado };
  });

  return (
    <Modal title="Legenda da meta" subtitle={a.descricao_atividade} size="lg" onClose={onClose}
      footer={<Button onClick={onClose}>Fechar</Button>}>
      <div className="ma-legenda">
        <section>
          <h3>Situação desta meta</h3>
          <p className="ma-legenda__destaque">
            {temMeta
              ? <><strong>{ROTULO_SITUACAO[situacao]}.</strong> Produzido {numero(a.producaoMensal)} de {numero(a.meta_mensal)}{unidade} no mês{a.faltaCumprir > 0 ? `; faltam ${numero(a.faltaCumprir)}.` : '.'}</>
              : <><strong>Sem meta numérica.</strong> Esta atividade não tem quantidade definida, por isso não é marcada como atingida ou não atingida.</>}
          </p>
          {resumo ? <p>Este é um item de <strong>resumo</strong>: mostra um total de referência, não recebe lançamento e não entra no cálculo de cumprimento.</p> : null}
        </section>

        <section>
          <h3>De onde vem</h3>
          {a.meta_avulsa_id ? (
            <p>Meta <strong>fora do contrato</strong>, cadastrada manualmente para este cargo{a.origem_criada_em ? ` em ${diaMes(a.origem_criada_em.slice(0, 10))}/${a.origem_criada_em.slice(0, 4)}` : ''}.</p>
          ) : (
            <p>Plano de trabalho do contrato{a.origem_modelo ? ` — ${a.origem_modelo.replace(/\.+$/, '')}` : ''}.</p>
          )}
          <ul>
            {a.origem_codigo ? <li>Código da atividade: {a.origem_codigo}</li> : null}
            {a.origem_documento ? <li>Documento: {a.origem_documento}{a.origem_pagina ? `, ${/^p/i.test(String(a.origem_pagina)) ? '' : 'página '}${a.origem_pagina}` : ''}</li> : null}
            <li>Referência: {a.quantidade_referencia == null ? 'sem quantidade definida' : `${numero(a.quantidade_referencia)}${unidade} por ${semanal ? 'semana' : 'mês'}`}</li>
            {a.origem_carga_horaria ? <li>Carga horária de referência: {a.origem_carga_horaria}h</li> : null}
            {a.origem_observacao ? <li>Observação do plano: {a.origem_observacao}</li> : null}
          </ul>
        </section>

        {temMeta ? (
          <>
            <section>
              <h3>Como a meta mensal é calculada</h3>
              <p>
                {semanal
                  ? <>Meta semanal × 4: {numero(a.quantidade_referencia)} × 4 = <strong>{numero(calculada)}</strong>.</>
                  : <>A referência já é mensal: <strong>{numero(calculada)}</strong>.</>}
              </p>
              {ajustada ? <p>A meta foi <strong>ajustada manualmente</strong> e hoje é <strong>{numero(a.meta_mensal)}</strong>. Justificativa: {a.meta_mensal_ajustada_motivo}</p> : null}
              {n > 0 ? <p>Divisão inicial: {numero(a.meta_mensal)} ÷ {n} semanas = <strong>{inicial.map((m) => numero(m)).join(' · ')}</strong>.</p> : null}
            </section>

            {n > 0 ? (
              <section>
                <h3>Meta de cada semana</h3>
                <div className="ma-legenda__tabela">
                  <table>
                    <thead><tr><th>Semana</th><th>Divisão inicial</th><th>Conta atual (saldo ÷ semanas restantes)</th><th>Produção</th><th>Situação</th></tr></thead>
                    <tbody>
                      {linhas.map((l, i) => (
                        <tr key={l.numero}>
                          <td><strong>{l.numero}</strong>{l.periodo ? <><br />{diaMes(l.periodo.data_inicio)} a {diaMes(l.periodo.data_fim)}</> : null}</td>
                          <td>{numero(inicial[i])}</td>
                          <td>{l.conta}</td>
                          <td>{l.producao == null ? 'Em branco' : numero(l.producao)}</td>
                          <td>{l.estado ? ROTULO_SITUACAO[l.estado] : 'Sem saldo'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul>
                  <li>O que não for feito em uma semana é somado ao saldo e dividido pelas semanas seguintes.</li>
                  <li>Produzir acima da meta da semana diminui a meta das próximas.</li>
                  <li><strong>Campo em branco não é zero:</strong> a conta supõe que a meta daquela semana será feita. Para repassar o saldo, lance 0.</li>
                  <li>Divisão não exata é arredondada para cima na semana atual.</li>
                  <li>No fim do mês, a soma das {n} semanas é comparada com a meta mensal: igual ou maior é <strong>Atingida</strong>; menor é <strong>Não atingida</strong>.</li>
                </ul>
              </section>
            ) : null}
          </>
        ) : null}

        <section>
          <h3>O que cada informação do bloco mostra</h3>
          <dl>
            <div><dt>Referência e periodicidade</dt><dd>Quantidade definida na origem da meta e se vale por semana ou por mês.</dd></div>
            <div><dt>Situação (etiqueta colorida)</dt><dd>Atingida (verde): a produção do mês alcançou a meta. Em andamento (amarelo): ainda abaixo, com o mês em aberto. Não atingida (vermelho): o período terminou abaixo da meta. Sem meta numérica (cinza): não há quantidade a cumprir.</dd></div>
            <div><dt>Meta mensal</dt><dd>Total a cumprir no mês.</dd></div>
            <div><dt>Produção mensal</dt><dd>Soma do que foi lançado nas semanas.</dd></div>
            <div><dt>Falta cumprir</dt><dd>Meta mensal menos a produção mensal; nunca fica abaixo de zero.</dd></div>
            <div><dt>Cumprimento</dt><dd>Produção mensal dividida pela meta mensal, em porcentagem. Pode passar de 100%, e o excedente aparece ao lado.</dd></div>
            <div><dt>Meta da semana</dt><dd>Quanto fazer naquela semana, já com o saldo redistribuído.</dd></div>
            <div><dt>Produção (por semana)</dt><dd>Onde se lança o que foi feito. O valor é salvo ao sair do campo ou apertar Enter; alterar um valor já preenchido pede confirmação e fica no histórico.</dd></div>
            <div><dt>Situação da semana</dt><dd>Compara a produção lançada com a meta daquela semana. Não define sozinha o resultado do mês.</dd></div>
            <div><dt>Ajustar meta</dt><dd>Altera a meta mensal mediante justificativa. Disponível para Operador e Auditor, com a competência aberta.</dd></div>
          </dl>
        </section>
      </div>
    </Modal>
  );
}

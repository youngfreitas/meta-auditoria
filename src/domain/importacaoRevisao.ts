/** Revisão da importação antes de gravar: comparação por meta, modos de aplicação e apontamentos. Funções puras. */
import type { Update } from './importacao';

export type Modo = 'manter' | 'completar' | 'somar' | 'substituir';
export type Nivel = 'critico' | 'atencao' | 'info';
export type Status = 'nova' | 'igual' | 'divergente';

export const ROTULO_MODO: Record<Modo, string> = {
  manter: 'Manter o lançado',
  completar: 'Preencher só vazias',
  somar: 'Somar ao lançado',
  substituir: 'Substituir pelo arquivo',
};

export const ROTULO_STATUS: Record<Status, string> = { nova: 'Dado novo', igual: 'Já igual', divergente: 'Divergente' };

export interface Apontamento { codigo: string; nivel: Nivel; texto: string }

export interface InfoMeta {
  profissional: string; unidade: string; atividade: string;
  metaMensal: number; emulti?: boolean; resumo?: boolean;
}

export interface SemanaRevisao { semana: number; atual?: number; arquivo?: number }

export interface MetaRevisao extends InfoMeta {
  meta_id: string;
  status: Status;
  semanas: SemanaRevisao[];
  totalAtual: number;
  totalArquivo: number;
  linhas: number[];
  apontamentos: Apontamento[];
}

export interface Periodo { numero: number; data_inicio: string; data_fim: string }

const soma = (v: (number | undefined)[]) => v.reduce<number>((t, n) => t + (n ?? 0), 0);

export function montarRevisao(
  updates: Update[], atuais: Map<string, number>, metas: Map<string, InfoMeta>,
  origens: Record<string, number[]>, periodos: Periodo[], hoje: string,
): MetaRevisao[] {
  const porMeta = new Map<string, Map<number, number>>();
  for (const u of updates) {
    if (u.quantidade === null) continue;
    if (!porMeta.has(u.vinculo_meta_id)) porMeta.set(u.vinculo_meta_id, new Map());
    porMeta.get(u.vinculo_meta_id)!.set(u.semana, u.quantidade);
  }
  const lista: MetaRevisao[] = [];
  for (const [meta_id, arquivo] of porMeta) {
    const info = metas.get(meta_id);
    if (!info) continue;
    const semanas = periodos.map((p) => ({ semana: p.numero, atual: atuais.get(`${meta_id}|${p.numero}`), arquivo: arquivo.get(p.numero) }));
    const comArquivo = semanas.filter((s) => s.arquivo !== undefined);
    const conflitos = comArquivo.filter((s) => s.atual !== undefined && s.atual !== s.arquivo);
    const vazias = comArquivo.filter((s) => s.atual === undefined);
    const iguais = comArquivo.filter((s) => s.atual === s.arquivo);
    const status: Status = conflitos.length ? 'divergente' : vazias.length ? 'nova' : 'igual';
    const totalAtual = soma(semanas.map((s) => s.atual));
    const totalArquivo = soma(semanas.map((s) => s.arquivo));
    const linhas = origens[meta_id] ?? [];
    const ap: Apontamento[] = [];
    const add = (codigo: string, nivel: Nivel, texto: string) => ap.push({ codigo, nivel, texto });
    const nums = (l: SemanaRevisao[]) => l.map((s) => `S${s.semana}`).join(', ');

    if (conflitos.length) add('divergente', 'atencao', `Valor diferente do já lançado em ${nums(conflitos)}.`);
    const menores = conflitos.filter((s) => s.arquivo! < s.atual!);
    if (menores.length) add('reducao', 'critico', `O arquivo é menor que o lançado em ${nums(menores)}: substituir reduz a produção.`);
    const saltos = conflitos.filter((s) => Math.abs(s.arquivo! - s.atual!) >= 10 && Math.abs(s.arquivo! - s.atual!) > Math.max(s.atual!, 1) * 0.5);
    if (saltos.length) add('salto', 'atencao', `Diferença acima de 50% em ${nums(saltos)}.`);
    // Total do mês digitado em uma única semana: completar ou somar contaria em dobro.
    const preenchidas = semanas.filter((s) => (s.atual ?? 0) > 0);
    if (status !== 'igual' && preenchidas.length === 1 && comArquivo.filter((s) => s.arquivo! > 0).length > 1 && preenchidas[0].atual === totalArquivo) {
      add('total_em_uma_semana', 'critico', `A S${preenchidas[0].semana} lançada é igual ao total do arquivo: parece o mês inteiro digitado em uma semana.`);
    }
    if (iguais.some((s) => s.arquivo! > 0)) add('repetido', status === 'igual' ? 'info' : 'atencao', `${nums(iguais)} já igual ao arquivo: somar contaria em dobro.`);
    if (conflitos.length === 0 && vazias.length && totalAtual > 0) add('parcial', 'atencao', 'Já há produção em outras semanas: confira se não é a mesma lançada em outro período.');
    const futuras = comArquivo.filter((s) => s.arquivo! > 0 && (periodos.find((p) => p.numero === s.semana)?.data_inicio ?? '') > hoje);
    if (futuras.length) add('futuro', 'critico', `Há produção em período que ainda não começou (${nums(futuras)}). Confira o mês escolhido.`);
    if (info.resumo) add('resumo', 'critico', 'Esta é uma linha de resumo; normalmente não recebe lançamento.');
    if (!(info.metaMensal > 0)) add('sem_meta', 'info', 'Atividade sem meta numérica.');
    else if (totalArquivo >= info.metaMensal * 2 && totalArquivo - info.metaMensal >= 10) add('muito_acima', 'atencao', `Arquivo com ${Math.round((totalArquivo / info.metaMensal) * 100)}% da meta mensal.`);
    if (linhas.length > 1) add('somado', info.emulti ? 'info' : 'atencao', `${linhas.length} linhas do arquivo somadas nesta meta (${info.emulti ? 'eMulti' : 'linhas repetidas'}).`);

    lista.push({ ...info, meta_id, status, semanas, totalAtual, totalArquivo, linhas, apontamentos: ap });
  }
  return lista.sort((a, b) => a.unidade.localeCompare(b.unidade, 'pt-BR') || a.profissional.localeCompare(b.profissional, 'pt-BR') || a.atividade.localeCompare(b.atividade, 'pt-BR'));
}

/** Sugestão segura: só dado novo entra sozinho; o que já tem lançamento fica como está. */
export const modoSugerido = (m: MetaRevisao): Modo => (m.status === 'nova' ? 'completar' : 'manter');

/** Valor que a semana terá depois de aplicar o modo. `undefined` = continua vazia. */
export function valorFinal(s: SemanaRevisao, modo: Modo): number | undefined {
  if (s.arquivo === undefined || modo === 'manter') return s.atual;
  if (modo === 'completar') return s.atual ?? s.arquivo;
  if (modo === 'somar') return (s.atual ?? 0) + s.arquivo;
  return s.arquivo;
}

/** Somente as semanas que mudam de valor. */
export function updatesDaMeta(m: MetaRevisao, modo: Modo): { vinculo_meta_id: string; semana: number; quantidade: number }[] {
  return m.semanas.flatMap((s) => {
    const q = valorFinal(s, modo);
    return q === undefined || q === s.atual ? [] : [{ vinculo_meta_id: m.meta_id, semana: s.semana, quantidade: q }];
  });
}

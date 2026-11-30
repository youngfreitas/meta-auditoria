import type { ReactNode } from 'react';
import type { Cargo, Equipe, Professional, TipoCadastro, Unit, Vinculo, Competencia, Contract, User } from '../../types';

export interface CadastrosDados {
  unidades: Unit[];
  equipes: Equipe[];
  cargos: Cargo[];
  profissionais: Professional[];
  vinculos: Vinculo[];
}

export interface AlvoExclusao { tipo: TipoCadastro; id: string; nome: string }

export interface TabProps {
  dados: CadastrosDados;
  contracts: Contract[];
  competencias: Competencia[];
  activeCompetenciaId?: string;
  currentUser: User | null;
  /** Recarrega listas e avisa o App. */
  reload: () => void;
  feedback: (msg: string) => void;
  excluir: (alvo: AlvoExclusao) => void;
  filtroInicial?: string;
  /** Lote fixo (acompanhamento): novas unidades nascem nele e o lote não é editável. */
  loteFixoId?: string;
  /** Abre as metas do cargo (ligação cargo ↔ meta e metas fora do contrato). */
  onMetasCargo?: (cargo: Cargo) => void;
  /** Abre a lista de equipes filtrada por uma unidade. */
  onEquipesDaUnidade?: (unit: Unit) => void;
}

export const norm = (s?: string | null) => (s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-end gap-3 mb-4">{children}</div>;
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="text-body text-ink-muted py-8 text-center">{children}</p>;
}

export function FormErro({ msg }: { msg: string | null }) {
  return msg ? <p role="alert" className="text-caption text-danger bg-danger-soft rounded-md px-3 py-2">{msg}</p> : null;
}

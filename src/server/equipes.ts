import { db } from './db';
import { equipeConflitante } from '../domain/equipes';

/**
 * Valida a equipe escolhida para um vínculo: a equipe precisa existir, ser da mesma unidade do vínculo e o
 * profissional não pode estar em OUTRA equipe na mesma competência. Devolve a mensagem de erro (e o status) ou `null`.
 */
export function validarEquipeDoVinculo(
  q: { competencia_id: string; professional_id: string; unit_id: string; team_id: string; vinculo_id?: string },
): { status: number; erro: string } | null {
  const team = db.prepare('SELECT id, nome, unit_id FROM teams WHERE id = ?').get(q.team_id) as any;
  if (!team) return { status: 404, erro: 'Equipe não encontrada' };
  if (team.unit_id !== q.unit_id) return { status: 400, erro: 'A equipe escolhida pertence a outra unidade.' };

  const doProfissional = db.prepare('SELECT id, competencia_id, professional_id, team_id FROM vinculos_mensais WHERE competencia_id = ? AND professional_id = ?')
    .all(q.competencia_id, q.professional_id) as any[];
  const outro = equipeConflitante(doProfissional, q);
  if (outro) {
    const atual = db.prepare('SELECT nome FROM teams WHERE id = ?').get(outro.team_id) as any;
    const prof = db.prepare('SELECT nome_completo FROM professionals WHERE id = ?').get(q.professional_id) as any;
    const comp = db.prepare('SELECT nome FROM competencias WHERE id = ?').get(q.competencia_id) as any;
    return { status: 409, erro: `${prof?.nome_completo ?? 'O profissional'} já está na equipe ${atual?.nome ?? ''} em ${comp?.nome ?? 'esta competência'}.` };
  }
  return null;
}

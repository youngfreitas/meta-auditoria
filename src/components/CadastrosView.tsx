import React, { useState, useEffect } from 'react';
import {
  Building2,
  Users2,
  UserCheck,
  Briefcase,
  Plus,
  Edit2,
  CheckCircle,
  AlertCircle,
  Search,
  Link2,
  Trash2,
  ExternalLink,
} from 'lucide-react';
import { Unit, Team, Cargo, Professional, Contract, User, Competencia } from '../types';
import { api } from '../services/api';
import { VincularProfissionalModal } from './VincularProfissionalModal';

interface CadastrosViewProps {
  contracts: Contract[];
  currentUser: User | null;
  competencias: Competencia[];
  activeCompetenciaId?: string;
  onRefreshAll?: () => void;
}

export const CadastrosView: React.FC<CadastrosViewProps> = ({
  contracts,
  currentUser,
  competencias,
  activeCompetenciaId,
  onRefreshAll,
}) => {
  const [subTab, setSubTab] = useState<'unidades' | 'equipes' | 'cargos' | 'profissionais'>('profissionais');

  const [unidades, setUnidades] = useState<Unit[]>([]);
  const [equipes, setEquipes] = useState<Team[]>([]);
  const [cargos, setCargos] = useState<Cargo[]>([]);
  const [profissionais, setProfissionais] = useState<Professional[]>([]);
  const [vinculos, setVinculos] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Modals state
  const [showUnitModal, setShowUnitModal] = useState<boolean>(false);
  const [unitForm, setUnitForm] = useState<Partial<Unit>>({ situacao: 'ativo', lote_id: 'lote-1' });

  const [showTeamModal, setShowTeamModal] = useState<boolean>(false);
  const [teamForm, setTeamForm] = useState<Partial<Team>>({ tipo: 'ESF' });

  const [showProfModal, setShowProfModal] = useState<boolean>(false);
  const [profForm, setProfForm] = useState<Partial<Professional>>({ situacao: 'ativo' });

  // Vincular Modal State
  const [showVincularModal, setShowVincularModal] = useState<boolean>(false);
  const [vincularProfId, setVincularProfId] = useState<string | undefined>(undefined);

  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [u, e, c, p, v] = await Promise.all([
        api.getUnidades(),
        api.getEquipes(),
        api.getCargos(),
        api.getProfissionais(),
        api.getVinculos(),
      ]);
      setUnidades(u);
      setEquipes(e);
      setCargos(c);
      setProfissionais(p);
      setVinculos(v);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitForm.nome || !unitForm.lote_id) return;
    try {
      await api.createOrUpdateUnidade({
        ...unitForm,
        user_id: currentUser?.id || 'usr-admin',
        user_nome: currentUser?.nome || 'Usuário',
      });
      setShowUnitModal(false);
      setUnitForm({ situacao: 'ativo', lote_id: 'lote-1' });
      setFeedback('Unidade de saúde salva com sucesso!');
      setTimeout(() => setFeedback(null), 3000);
      loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamForm.nome || !teamForm.unit_id) return;
    try {
      await api.createOrUpdateEquipe({
        ...teamForm,
        user_id: currentUser?.id || 'usr-admin',
        user_nome: currentUser?.nome || 'Usuário',
      });
      setShowTeamModal(false);
      setTeamForm({ tipo: 'ESF' });
      setFeedback('Equipe salva com sucesso!');
      setTimeout(() => setFeedback(null), 3000);
      loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleSaveProf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profForm.nome_completo) return;
    try {
      await api.createOrUpdateProfissional({
        id: profForm.id,
        nome_completo: profForm.nome_completo,
        situacao: profForm.situacao,
        user_id: currentUser?.id || 'usr-admin',
        user_nome: currentUser?.nome || 'Usuário',
      });
      setShowProfModal(false);
      setProfForm({ situacao: 'ativo' });
      setFeedback('Profissional cadastrado com sucesso!');
      setTimeout(() => setFeedback(null), 3000);
      loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDeleteVinculo = async (vinculoId: string, profNome: string) => {
    if (!confirm(`Deseja desvincular o profissional ${profNome} desta lotação?`)) return;
    try {
      await api.deleteVinculo(vinculoId, {
        id: currentUser?.id || 'usr-admin',
        nome: currentUser?.nome || 'Usuário',
      });
      setFeedback('Vínculo removido com sucesso!');
      setTimeout(() => setFeedback(null), 3000);
      loadData();
      if (onRefreshAll) onRefreshAll();
    } catch (err: any) {
      alert(err.message || 'Erro ao remover vínculo');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Sub-Tabs */}
      <div className="bg-surface rounded-lg p-5 border border-line shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink flex items-center gap-2">
              <Building2 className="w-5 h-5 text-accent-ink" />
              <span>Cadastros Estruturais da Rede Municipal</span>
            </h2>
            <p className="text-xs text-ink-muted">
              Gestão de Unidades (CNES 7 dígitos), Equipes (INE 10 dígitos), Cargos e Profissionais.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {subTab === 'unidades' && (
              <button
                onClick={() => {
                  setUnitForm({ situacao: 'ativo', lote_id: 'lote-1' });
                  setShowUnitModal(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-on-primary bg-primary hover:bg-primary-hover rounded-full transition"
              >
                <Plus className="w-4 h-4" /> Nova Unidade
              </button>
            )}
            {subTab === 'equipes' && (
              <button
                onClick={() => {
                  setTeamForm({ tipo: 'ESF', unit_id: unidades[0]?.id });
                  setShowTeamModal(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-on-primary bg-primary hover:bg-primary-hover rounded-full transition"
              >
                <Plus className="w-4 h-4" /> Nova Equipe
              </button>
            )}
            {subTab === 'profissionais' && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setVincularProfId(undefined);
                    setShowVincularModal(true);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-accent-ink bg-accent-soft border border-accent-ink/30 hover:brightness-95 rounded-md transition shadow-sm"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Vincular a Unidade/Equipe</span>
                </button>
                <button
                  onClick={() => {
                    setProfForm({ situacao: 'ativo' });
                    setShowProfModal(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-on-primary bg-primary hover:bg-primary-hover rounded-full transition shadow-sm"
                >
                  <Plus className="w-4 h-4" /> Novo Profissional
                </button>
              </div>
            )}
          </div>
        </div>

        {feedback && (
          <div className="p-3 bg-success-soft text-success rounded-md text-xs flex items-center gap-2 border border-success/30">
            <CheckCircle className="w-4 h-4" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Sub-tabs buttons */}
        <div className="flex border-b border-line space-x-2">
          {[
            { id: 'unidades', label: 'Unidades / Estabelecimentos', icon: Building2, count: unidades.length },
            { id: 'equipes', label: 'Equipes (INE)', icon: Users2, count: equipes.length },
            { id: 'cargos', label: 'Cargos & CBOs', icon: Briefcase, count: cargos.length },
            { id: 'profissionais', label: 'Profissionais & Vínculos', icon: UserCheck, count: profissionais.length },
          ].map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setSubTab(item.id as any)}
                className={`flex items-center gap-2 py-2.5 px-3 text-xs font-bold border-b-2 transition ${
 active
 ?'border-accent-ink text-accent-ink'
 :'border-transparent text-ink-muted hover:text-ink'
 }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
                <span className="ml-1 text-[10px] px-1.5 py-0.2 rounded-full bg-surface-sunken text-ink-muted">
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: Unidades */}
      {subTab === 'unidades' && (
        <div className="bg-surface rounded-lg border border-line overflow-hidden shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-sunken text-ink font-semibold border-b border-line">
              <tr>
                <th className="p-3.5">Nome do Estabelecimento</th>
                <th className="p-3.5">CNES (7 dígitos)</th>
                <th className="p-3.5">Tipo de Serviço</th>
                <th className="p-3.5">Lote Contratual</th>
                <th className="p-3.5 text-center">Situação</th>
                <th className="p-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {unidades.map((u) => (
                <tr key={u.id} className="hover:bg-surface-sunken/50">
                  <td className="p-3.5 font-bold text-ink">{u.nome}</td>
                  <td className="p-3.5 font-mono text-ink-muted">{u.cnes || 'Não informado'}</td>
                  <td className="p-3.5 text-ink-muted">{u.tipo_servico}</td>
                  <td className="p-3.5 font-semibold text-accent-ink">Lote {u.lote_numero} - {u.lote_area}</td>
                  <td className="p-3.5 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${u.situacao ==='ativo'?'bg-success-soft text-success':'bg-surface-sunken text-ink'}`}>
                      {u.situacao}
                    </span>
                  </td>
                  <td className="p-3.5 text-right">
                    <button
                      onClick={() => {
                        setUnitForm(u);
                        setShowUnitModal(true);
                      }}
                      className="p-1 text-ink-subtle hover:text-accent-ink"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 2: Equipes */}
      {subTab === 'equipes' && (
        <div className="bg-surface rounded-lg border border-line overflow-hidden shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-sunken text-ink font-semibold border-b border-line">
              <tr>
                <th className="p-3.5">Nome da Equipe</th>
                <th className="p-3.5">Unidade Vinculada</th>
                <th className="p-3.5">Tipo</th>
                <th className="p-3.5">INE (10 dígitos)</th>
                <th className="p-3.5">Código Local</th>
                <th className="p-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {equipes.map((t) => (
                <tr key={t.id} className="hover:bg-surface-sunken/50">
                  <td className="p-3.5 font-bold text-ink">{t.nome}</td>
                  <td className="p-3.5 font-medium text-ink">{t.unidade_nome}</td>
                  <td className="p-3.5">
                    <span className="px-2 py-0.5 rounded bg-accent-soft text-accent-ink font-bold text-[10px]">
                      {t.tipo}
                    </span>
                  </td>
                  <td className="p-3.5 font-mono text-ink-muted">{t.ine || 'Não informado'}</td>
                  <td className="p-3.5 text-ink-muted">{t.codigo_local || '-'}</td>
                  <td className="p-3.5 text-right">
                    <button
                      onClick={() => {
                        setTeamForm(t);
                        setShowTeamModal(true);
                      }}
                      className="p-1 text-ink-subtle hover:text-accent-ink"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 3: Cargos */}
      {subTab === 'cargos' && (
        <div className="bg-surface rounded-lg border border-line overflow-hidden shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-sunken text-ink font-semibold border-b border-line">
              <tr>
                <th className="p-3.5">Nome do Cargo</th>
                <th className="p-3.5">CBO</th>
                <th className="p-3.5 text-center">Categoria ACS (População Vinculada)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {cargos.map((c) => (
                <tr key={c.id} className="hover:bg-surface-sunken/50">
                  <td className="p-3.5 font-bold text-ink">{c.nome}</td>
                  <td className="p-3.5 font-mono text-ink-muted">{c.cbo || '-'}</td>
                  <td className="p-3.5 text-center">
                    {c.is_acs === 1 ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-success-soft text-success">
                        Sim (Exibe População Vinculada)
                      </span>
                    ) : (
                      <span className="text-ink-subtle text-xs">Não</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 4: Profissionais */}
      {subTab === 'profissionais' && (
        <div className="bg-surface rounded-lg border border-line overflow-hidden shadow-sm">
          <div className="p-3 border-b border-line">
            <input
              type="text"
              placeholder="Buscar profissional por nome..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full max-w-sm px-3 py-1.5 text-xs bg-surface-sunken border border-line rounded-sm"
            />
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-sunken text-ink font-semibold border-b border-line">
              <tr>
                <th className="p-3.5">Nome Completo do Profissional</th>
                <th className="p-3.5 text-center">Total de Vínculos Registrados</th>
                <th className="p-3.5 text-center">Situação</th>
                <th className="p-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {profissionais
                .filter((p) => p.nome_completo.toLowerCase().includes(searchTerm.toLowerCase()))
                .map((p) => {
                  const profVinculos = vinculos.filter((v) => v.professional_id === p.id);
                  return (
                    <tr key={p.id} className="hover:bg-surface-sunken/50">
                      <td className="p-3.5">
                        <div className="font-bold text-ink text-sm">{p.nome_completo}</div>
                        {profVinculos.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {profVinculos.map((v) => (
                              <div
                                key={v.id}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-surface-sunken text-[11px] text-ink border border-line"
                              >
                                <span className="font-bold text-accent-ink">{v.competencia_nome}:</span>
                                <span className="font-semibold text-ink">{v.unit_nome}</span>
                                {v.team_nome && <span className="text-ink-muted">({v.team_nome})</span>}
                                <span>•</span>
                                <span>{v.cargo_nome} ({v.carga_horaria}h)</span>
                                {v.acs_populacao !== null && v.acs_populacao !== undefined && (
                                  <span className="text-success font-bold">• {v.acs_populacao} hab.</span>
                                )}
                                {v.competencia_estado !== 'encerrada' && (
                                  <button
                                    onClick={() => handleDeleteVinculo(v.id, p.nome_completo)}
                                    title="Desvincular esta lotação"
                                    className="ml-1 text-ink-subtle hover:text-danger p-0.5 rounded transition"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[11px] text-warning font-medium mt-1">
                            Sem lotações ativas. Clique em "Vincular à Unidade/Equipe" para alocar este profissional.
                          </div>
                        )}
                      </td>
                      <td className="p-3.5 text-center font-bold text-accent-ink text-sm">
                        {profVinculos.length}
                      </td>
                      <td className="p-3.5 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${p.situacao ==='ativo'?'bg-success-soft text-success':'bg-surface-sunken text-ink'}`}>
                          {p.situacao}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => {
                              setVincularProfId(p.id);
                              setShowVincularModal(true);
                            }}
                            className="flex items-center gap-1 px-2.5 py-1 bg-accent-soft hover:brightness-95 text-accent-ink rounded-sm text-xs font-semibold transition border border-accent-ink/30 shadow-sm"
                            title="Vincular à Unidade e Equipe"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            <span>Vincular</span>
                          </button>
                          <button
                            onClick={() => {
                              setProfForm(p);
                              setShowProfModal(true);
                            }}
                            className="p-1 text-ink-subtle hover:text-accent-ink rounded transition"
                            title="Editar Profissional"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Unidade */}
      {showUnitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dock/60 backdrop-blur-sm p-4">
          <div className="bg-surface rounded-lg max-w-md w-full border border-line shadow-lg p-6 space-y-4">
            <h3 className="text-base font-bold text-ink">
              {unitForm.id ? 'Editar Unidade' : 'Cadastrar Nova Unidade'}
            </h3>
            <form onSubmit={handleSaveUnit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Nome da Unidade / Estabelecimento</label>
                <input
                  type="text"
                  required
                  value={unitForm.nome || ''}
                  onChange={(e) => setUnitForm({ ...unitForm, nome: e.target.value })}
                  placeholder="Ex: UBS Maranduba"
                  className="w-full px-3 py-2 bg-surface-sunken border border-line rounded-sm"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">CNES (7 dígitos, opcional)</label>
                <input
                  type="text"
                  maxLength={7}
                  value={unitForm.cnes || ''}
                  onChange={(e) => setUnitForm({ ...unitForm, cnes: e.target.value })}
                  placeholder="Ex: 2080148 (sem código fictício se não houver)"
                  className="w-full px-3 py-2 bg-surface-sunken border border-line rounded-sm font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Lote Contratual</label>
                <select
                  value={unitForm.lote_id || 'lote-1'}
                  onChange={(e) => setUnitForm({ ...unitForm, lote_id: e.target.value })}
                  className="w-full px-3 py-2 bg-surface-sunken border border-line rounded-sm"
                >
                  {contracts[0]?.lots?.map((l) => (
                    <option key={l.id} value={l.id}>Lote {l.numero} - {l.area}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Tipo de Serviço</label>
                <input
                  type="text"
                  value={unitForm.tipo_servico || 'Atenção Básica'}
                  onChange={(e) => setUnitForm({ ...unitForm, tipo_servico: e.target.value })}
                  className="w-full px-3 py-2 bg-surface-sunken border border-line rounded-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button type="button" onClick={() => setShowUnitModal(false)} className="px-3 py-1.5 rounded-sm text-ink-muted">Cancelar</button>
                <button type="submit" className="px-4 py-1.5 bg-primary text-on-primary font-semibold rounded-full">Salvar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Equipe */}
      {showTeamModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dock/60 backdrop-blur-sm p-4">
          <div className="bg-surface rounded-lg max-w-md w-full border border-line shadow-lg p-6 space-y-4">
            <h3 className="text-base font-bold text-ink">
              {teamForm.id ? 'Editar Equipe' : 'Cadastrar Nova Equipe'}
            </h3>
            <form onSubmit={handleSaveTeam} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Nome da Equipe</label>
                <input
                  type="text"
                  required
                  value={teamForm.nome || ''}
                  onChange={(e) => setTeamForm({ ...teamForm, nome: e.target.value })}
                  placeholder="Ex: Equipe ESF Maranduba Sul"
                  className="w-full px-3 py-2 bg-surface-sunken border border-line rounded-sm"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Unidade</label>
                <select
                  value={teamForm.unit_id || unidades[0]?.id}
                  onChange={(e) => setTeamForm({ ...teamForm, unit_id: e.target.value })}
                  className="w-full px-3 py-2 bg-surface-sunken border border-line rounded-sm"
                >
                  {unidades.map((u) => (
                    <option key={u.id} value={u.id}>{u.nome}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">INE (10 dígitos com zeros)</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={teamForm.ine || ''}
                    onChange={(e) => setTeamForm({ ...teamForm, ine: e.target.value })}
                    placeholder="Ex: 0001518290"
                    className="w-full px-3 py-2 bg-surface-sunken border border-line rounded-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Tipo de Equipe</label>
                  <select
                    value={teamForm.tipo || 'ESF'}
                    onChange={(e) => setTeamForm({ ...teamForm, tipo: e.target.value })}
                    className="w-full px-3 py-2 bg-surface-sunken border border-line rounded-sm"
                  >
                    <option value="ESF">ESF</option>
                    <option value="ESB">ESB</option>
                    <option value="eMulti">eMulti</option>
                    <option value="EMAD">EMAD</option>
                    <option value="Outro">Outro</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button type="button" onClick={() => setShowTeamModal(false)} className="px-3 py-1.5 rounded-sm text-ink-muted">Cancelar</button>
                <button type="submit" className="px-4 py-1.5 bg-primary text-on-primary font-semibold rounded-full">Salvar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Profissional */}
      {showProfModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dock/60 backdrop-blur-sm p-4">
          <div className="bg-surface rounded-lg max-w-md w-full border border-line shadow-lg p-6 space-y-4">
            <h3 className="text-base font-bold text-ink">
              {profForm.id ? 'Editar Profissional' : 'Novo Profissional'}
            </h3>
            <form onSubmit={handleSaveProf} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Nome Completo</label>
                <input
                  type="text"
                  required
                  value={profForm.nome_completo || ''}
                  onChange={(e) => setProfForm({ ...profForm, nome_completo: e.target.value })}
                  placeholder="Nome completo do servidor / contratado"
                  className="w-full px-3 py-2 bg-surface-sunken border border-line rounded-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button type="button" onClick={() => setShowProfModal(false)} className="px-3 py-1.5 rounded-sm text-ink-muted">Cancelar</button>
                <button type="submit" className="px-4 py-1.5 bg-primary text-on-primary font-semibold rounded-full">Salvar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Vincular Profissional à Unidade e Equipe */}
      <VincularProfissionalModal
        isOpen={showVincularModal}
        onClose={() => setShowVincularModal(false)}
        initialProfessionalId={vincularProfId}
        initialCompetenciaId={activeCompetenciaId}
        competencias={competencias}
        professionals={profissionais}
        units={unidades}
        teams={equipes}
        cargos={cargos}
        currentUser={currentUser}
        onSuccess={() => {
          setFeedback('Profissional vinculado com sucesso! As metas mensais foram geradas e o profissional já está disponível no acompanhamento.');
          setTimeout(() => setFeedback(null), 4000);
          loadData();
          if (onRefreshAll) onRefreshAll();
        }}
      />
    </div>
  );
};

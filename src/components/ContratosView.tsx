import { Button, IconButton, Input, Modal, Select, Textarea, Tabs } from '../ui';
import { Table } from '../ui/Table';
import React, { useState, useEffect } from 'react';
import { NovaCompetenciaModal } from './NovaCompetenciaModal';
import { ProfissionaisEnquadrados } from './cadastros/ProfissionaisEnquadrados';
import {
  FileText,
  Calendar,
  Plus,
  Edit3,
  Trash2,
  CheckCircle,
  AlertCircle,
  Clock,
  DollarSign,
  Building2,
  Users,
  Target,
  Copy,
  ArrowRight,
  Lock,
  Unlock,
  Layers,
  Briefcase,
  FileCheck,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  Info,
  Scale,
  FileSignature,
  BookmarkCheck,
  ScrollText,
  Percent,
  Check,
  ExternalLink,
} from 'lucide-react';
import {
  Contract,
  Competencia,
  User,
  Cargo,
  MetaModeloItem,
  TermoReferencia,
  TermoAditivo,
  TermoApostilamento,
  AditivoTipo,
  ApostilamentoTipo,
} from '../types';
import { api } from '../services/api';
import { useAuth } from '../auth/AuthContext';

interface ContratosViewProps {
  contracts: Contract[];
  competencias: Competencia[];
  currentUser: User | null;
  onRefresh: () => void;
  onSelectCompetencia: (id: string) => void;
}

const instrumentTypes: Record<string, string> = {
  contrato_gestao: 'Contrato de gestão',
  contrato_servico: 'Contrato de prestação de serviços',
  convenio: 'Convênio',
  termo_parceria: 'Termo de parceria',
};

/** Logo da entidade parceira (arquivo em public/brand). Some se o arquivo não existir. */
function LogoEntidade({ entidade, className }: { entidade?: string | null; className: string }) {
  const [falhou, setFalhou] = useState(false);
  if (falhou || !/santa casa/i.test(entidade ?? '')) return null;
  return <img src="/brand/santa-casa.png" alt="Santa Casa de Ubatuba" onError={() => setFalhou(true)} className={`rounded-md bg-white object-contain p-1 ${className}`} />;
}

/** Mostra o controle só para quem tem a permissão (o servidor também bloqueia). */
const Se = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => (ok ? <>{children}</> : null);

export const ContratosView: React.FC<ContratosViewProps> = ({
  contracts,
  competencias,
  currentUser,
  onRefresh,
  onSelectCompetencia,
}) => {
  const { pode } = useAuth();
  const podeEditar = pode('contrato.editar');
  const podeCriarComp = pode('competencia.criar');
  const podeGerirComp = pode('competencia.gerir');
  const [selectedContractId, setSelectedContractId] = useState<string>('');
  const [activeSubTab, setActiveSubTab] = useState<
    | 'visao_geral'
    | 'termo_referencia'
    | 'aditivos'
    | 'apostilamentos'
    | 'plano_trabalho'
    | 'metas'
    | 'competencias'
  >('visao_geral');
  const [loading, setLoading] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Cargos for target modal
  const [cargos, setCargos] = useState<Cargo[]>([]);

  // Contract Modal (New / Edit)
  const [showContractModal, setShowContractModal] = useState<boolean>(false);
  const [contractForm, setContractForm] = useState<Partial<Contract>>({
    tipo: 'contrato_gestao',
    status_vigencia: 'vigente',
  });

  // Termo de Referência Modal
  const [showTrModal, setShowTrModal] = useState<boolean>(false);
  const [trForm, setTrForm] = useState<Partial<TermoReferencia>>({});

  // Termo Aditivo Modal
  const [showAditivoModal, setShowAditivoModal] = useState<boolean>(false);
  const [aditivoForm, setAditivoForm] = useState<Partial<TermoAditivo>>({
    tipo: 'prorrogacao_vigencia',
    valor_acrescimo: 0,
    valor_supressao: 0,
  });

  // Termo de Apostilamento Modal
  const [showApostilamentoModal, setShowApostilamentoModal] = useState<boolean>(false);
  const [apostilamentoForm, setApostilamentoForm] = useState<Partial<TermoApostilamento>>({
    tipo: 'reajuste_indice',
    percentual_reajuste: 0,
    impacto_financeiro_mensal: 0,
  });

  // Meta Target Modal (Plano de Trabalho)
  const [showMetaModal, setShowMetaModal] = useState<boolean>(false);
  const [editandoMetaId, setEditandoMetaId] = useState<string | null>(null);
  const [metaForm, setMetaForm] = useState<{
    cargo_id?: string;
    codigo_atividade: string;
    descricao_atividade: string;
    natureza: 'individual';
    periodicidade: 'semanal' | 'mensal';
    quantidade_referencia: string;
    ordem: number;
  }>({
    codigo_atividade: '',
    descricao_atividade: '',
    natureza: 'individual',
    periodicidade: 'semanal',
    quantidade_referencia: '',
    ordem: 1,
  });

  // Competencia Modal inside Contract
  const [showCompModal, setShowCompModal] = useState<boolean>(false);
  const [newAno, setNewAno] = useState<number>(2026);
  const [newMes, setNewMes] = useState<number>(new Date().getMonth() + 2);

  // Copy Month Modal
  const [showCopyModal, setShowCopyModal] = useState<boolean>(false);
  const [copyTargetId, setCopyTargetId] = useState<string>('');
  const [copySourceId, setCopySourceId] = useState<string>('');

  // Status Change Modal
  const [statusModalComp, setStatusModalComp] = useState<Competencia | null>(null);
  const [targetStatus, setTargetStatus] = useState<string>('');
  const [reopenJustificativa, setReopenJustificativa] = useState<string>('');

  // Edit Plano de Trabalho Text inline
  const [editingPlanoText, setEditingPlanoText] = useState<boolean>(false);
  const [planoTextDraft, setPlanoTextDraft] = useState<string>('');

  useEffect(() => {
    const fetchCargos = async () => {
      try {
        const c = await api.getCargos();
        setCargos(c);
      } catch (err) {
        console.error('Erro ao buscar cargos:', err);
      }
    };
    fetchCargos();
  }, []);

  const selectedContract = contracts.find((c) => c.id === selectedContractId);

  useEffect(() => {
    if (selectedContract) {
      setPlanoTextDraft(selectedContract.plano_trabalho || '');
    }
  }, [selectedContract]);

  const mesesNomes = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  const contractCompetencias = competencias.filter(
    (c) => c.contrato_id === selectedContract?.id
  );

  const formatCurrency = (val?: number | null) => {
    if (val === null || val === undefined) return 'A confirmar';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return 'A confirmar';
    try {
      const [year, month, day] = dateStr.split('-');
      if (day && month && year) return `${day}/${month}/${year}`;
      return dateStr;
    } catch {
      return dateStr;
    }
  };

  const getDaysRemaining = (endDateStr?: string) => {
    if (!endDateStr) return null;
    try {
      const end = new Date(endDateStr);
      const now = new Date();
      const diffTime = end.getTime() - now.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return diffDays;
    } catch {
      return null;
    }
  };

  // HANDLERS
  const handleSaveContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contractForm.numero_processo || !contractForm.titulo || !contractForm.vigencia_inicio || !contractForm.vigencia_fim) {
      setFeedback({ text: 'Preencha todos os campos obrigatórios.', type: 'error' });
      return;
    }

    try {
      setLoading(true);
      await api.createOrUpdateContrato({
        ...contractForm,
        user_id: currentUser?.id || 'usr-admin',
        user_nome: currentUser?.nome || 'Usuário',
      });
      setFeedback({ text: 'Contrato/Convênio salvo com sucesso!', type: 'success' });
      setShowContractModal(false);
      onRefresh();
    } catch (err: any) {
      setFeedback({ text: err.message || 'Erro ao salvar contrato', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteContract = async (contractId: string) => {
    if (!confirm('Tem certeza de que deseja remover este contrato?')) return;
    try {
      setLoading(true);
      await api.deleteContrato(contractId, {
        id: currentUser?.id || 'usr-admin',
        nome: currentUser?.nome || 'Usuário',
      });
      setFeedback({ text: 'Contrato removido com sucesso!', type: 'success' });
      onRefresh();
    } catch (err: any) {
      setFeedback({ text: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  // TERMO DE REFERÊNCIA (TR)
  const handleSaveTr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContract) return;
    if (!trForm.numero_tr) {
      setFeedback({ text: 'Informe o número do Termo de Referência.', type: 'error' });
      return;
    }

    try {
      setLoading(true);
      await api.saveTermoReferencia(selectedContract.id, {
        ...trForm,
        user_id: currentUser?.id || 'usr-admin',
        user_nome: currentUser?.nome || 'Usuário',
      });
      setFeedback({ text: 'Termo de Referência atualizado com sucesso!', type: 'success' });
      setShowTrModal(false);
      onRefresh();
    } catch (err: any) {
      setFeedback({ text: err.message || 'Erro ao salvar TR', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  // TERMOS ADITIVOS
  const handleSaveAditivo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContract) return;
    if (!aditivoForm.numero || !aditivoForm.data_assinatura || !aditivoForm.objeto_justificativa) {
      setFeedback({ text: 'Preencha número, data de assinatura e justificativa do aditivo.', type: 'error' });
      return;
    }

    try {
      setLoading(true);
      await api.createAditivo(selectedContract.id, {
        ...aditivoForm,
        user_id: currentUser?.id || 'usr-admin',
        user_nome: currentUser?.nome || 'Usuário',
      });
      setFeedback({ text: 'Termo Aditivo registrado com sucesso! Vigência e valores foram atualizados.', type: 'success' });
      setShowAditivoModal(false);
      setAditivoForm({
        tipo: 'prorrogacao_vigencia',
        valor_acrescimo: 0,
        valor_supressao: 0,
      });
      onRefresh();
    } catch (err: any) {
      setFeedback({ text: err.message || 'Erro ao salvar Termo Aditivo', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAditivo = async (aditivoId: string) => {
    if (!selectedContract) return;
    if (!confirm('Deseja excluir este Termo Aditivo?')) return;
    try {
      setLoading(true);
      await api.deleteAditivo(selectedContract.id, aditivoId, {
        id: currentUser?.id || 'usr-admin',
        nome: currentUser?.nome || 'Usuário',
      });
      setFeedback({ text: 'Termo Aditivo excluído.', type: 'success' });
      onRefresh();
    } catch (err: any) {
      setFeedback({ text: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  // TERMOS DE APOSTILAMENTO
  const handleSaveApostilamento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContract) return;
    if (!apostilamentoForm.numero || !apostilamentoForm.data_emissao || !apostilamentoForm.descricao) {
      setFeedback({ text: 'Preencha número, data de emissão e descrição do apostilamento.', type: 'error' });
      return;
    }

    try {
      setLoading(true);
      await api.createApostilamento(selectedContract.id, {
        ...apostilamentoForm,
        user_id: currentUser?.id || 'usr-admin',
        user_nome: currentUser?.nome || 'Usuário',
      });
      setFeedback({ text: 'Termo de Apostilamento registrado com sucesso!', type: 'success' });
      setShowApostilamentoModal(false);
      setApostilamentoForm({
        tipo: 'reajuste_indice',
        percentual_reajuste: 0,
        impacto_financeiro_mensal: 0,
      });
      onRefresh();
    } catch (err: any) {
      setFeedback({ text: err.message || 'Erro ao registrar Apostilamento', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteApostilamento = async (apId: string) => {
    if (!selectedContract) return;
    if (!confirm('Deseja excluir este Termo de Apostilamento?')) return;
    try {
      setLoading(true);
      await api.deleteApostilamento(selectedContract.id, apId, {
        id: currentUser?.id || 'usr-admin',
        nome: currentUser?.nome || 'Usuário',
      });
      setFeedback({ text: 'Termo de Apostilamento excluído.', type: 'success' });
      onRefresh();
    } catch (err: any) {
      setFeedback({ text: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleSavePlanoText = async () => {
    if (!selectedContract) return;
    try {
      setLoading(true);
      await api.createOrUpdateContrato({
        ...selectedContract,
        plano_trabalho: planoTextDraft,
        user_id: currentUser?.id || 'usr-admin',
        user_nome: currentUser?.nome || 'Usuário',
      });
      setEditingPlanoText(false);
      setFeedback({ text: 'Plano de Trabalho atualizado com sucesso!', type: 'success' });
      onRefresh();
    } catch (err: any) {
      setFeedback({ text: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveMetaItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContract) return;
    if (!metaForm.codigo_atividade || !metaForm.descricao_atividade) {
      setFeedback({ text: 'Informe o código e a descrição da meta.', type: 'error' });
      return;
    }

    if (editandoMetaId) {
      try {
        setLoading(true);
        await api.updateContratoMeta(selectedContract.id, editandoMetaId, {
          descricao_atividade: metaForm.descricao_atividade,
          periodicidade: metaForm.periodicidade,
          quantidade_referencia: metaForm.quantidade_referencia ? parseInt(metaForm.quantidade_referencia, 10) : null,
          user_id: currentUser?.id || 'usr-admin',
          user_nome: currentUser?.nome || 'Usuário',
        });
        setFeedback({ text: 'Meta do plano atualizada.', type: 'success' });
        setShowMetaModal(false);
        setEditandoMetaId(null);
        onRefresh();
      } catch (err: any) {
        setFeedback({ text: err.message, type: 'error' });
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      setLoading(true);
      await api.createContratoMeta(selectedContract.id, {
        ...metaForm,
        cargo_id: metaForm.cargo_id,
        quantidade_referencia: metaForm.quantidade_referencia ? parseInt(metaForm.quantidade_referencia, 10) : null,
        user_id: currentUser?.id || 'usr-admin',
        user_nome: currentUser?.nome || 'Usuário',
      });
      setFeedback({ text: 'Meta adicionada ao Plano de Trabalho com sucesso!', type: 'success' });
      setShowMetaModal(false);
      setMetaForm({
        codigo_atividade: '',
        descricao_atividade: '',
        natureza: 'individual',
        periodicidade: 'semanal',
        quantidade_referencia: '',
        ordem: (selectedContract.meta_itens?.length || 0) + 1,
      });
      onRefresh();
    } catch (err: any) {
      setFeedback({ text: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteMetaItem = async (metaId: string) => {
    if (!selectedContract) return;
    if (!confirm('Deseja excluir esta meta do plano de trabalho?')) return;
    try {
      setLoading(true);
      await api.deleteContratoMeta(selectedContract.id, metaId, {
        id: currentUser?.id || 'usr-admin',
        nome: currentUser?.nome || 'Usuário',
      });
      setFeedback({ text: 'Meta removida do plano de trabalho!', type: 'success' });
      onRefresh();
    } catch (err: any) {
      setFeedback({ text: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleCopyConfig = async () => {
    if (!copyTargetId || !copySourceId) return;
    try {
      setLoading(true);
      const res = await api.copiarCompetencia(copyTargetId, copySourceId, {
        id: currentUser?.id || 'usr-admin',
        nome: currentUser?.nome || 'Usuário',
      });
      setFeedback({
        text: `Configuração copiada com sucesso! ${res.vinculos_copiados} vínculos e cadastros replicados. Nenhuma produção anterior foi copiada, garantindo saldo limpo.`,
        type: 'success',
      });
      setShowCopyModal(false);
      onRefresh();
    } catch (err: any) {
      setFeedback({ text: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalComp || !targetStatus) return;

    try {
      setLoading(true);
      await api.updateCompetenciaStatus(
        statusModalComp.id,
        targetStatus,
        {
          id: currentUser?.id || 'usr-admin',
          nome: currentUser?.nome || 'Operador',
          perfil: currentUser?.perfil || 'operador',
        },
        reopenJustificativa
      );
      setFeedback({
        text: `Status da competência ${statusModalComp.nome} alterado para "${targetStatus.replace('_', ' ')}"!`,
        type: 'success',
      });
      setStatusModalComp(null);
      setReopenJustificativa('');
      onRefresh();
    } catch (err: any) {
      setFeedback({ text: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const daysLeft = getDaysRemaining(selectedContract?.vigencia_fim);
  const tr = selectedContract?.termo_referencia;
  const aditivos = selectedContract?.aditivos || [];
  const apostilamentos = selectedContract?.apostilamentos || [];

  return (
    <div className="space-y-6">
      {/* Indicadores dos instrumentos */}
      <section className="ma-card ma-card--dark ma-herostats" aria-label="Resumo dos instrumentos">
        <dl>
          <div className="ma-herostats__main"><dt>Valor global ativo</dt><dd>{formatCurrency(contracts.some((c) => c.valor_global != null) ? contracts.reduce((acc, c) => acc + (c.valor_global || 0), 0) : null)}</dd></div>
          <div><dt>Contratos e convênios</dt><dd>{contracts.length}</dd></div>
          <div><dt>Termos de referência</dt><dd>{contracts.filter((c) => !!c.termo_referencia).length}</dd></div>
          <div><dt>Termos aditivos</dt><dd>{contracts.reduce((acc, c) => acc + (c.aditivos?.length || 0), 0)}</dd></div>
          <div><dt>Apostilamentos</dt><dd>{contracts.reduce((acc, c) => acc + (c.apostilamentos?.length || 0), 0)}</dd></div>
        </dl>
      </section>

      {feedback && (
        <div
          className={`p-3.5 rounded-md text-xs flex items-center justify-between border ${
 feedback.type ==='success'
 ?'bg-success-soft text-success border-success/30'
 :'bg-danger-soft text-danger border-danger/30'
 }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
          <Button variant="ghost" onClick={() => setFeedback(null)}>
            Fechar
          </Button>
        </div>
      )}

      {/* Main Container */}
      <div className="ma-card !p-0 overflow-hidden">
        {/* Header with Contract Switcher & New Button */}
        <div className="p-5 border-b border-line flex flex-col md:flex-row md:items-center justify-between gap-4 bg-surface-sunken/50">
          <div>
            <h2 className="text-heading-2 text-ink">Instrumentos de gestão</h2>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Se ok={podeEditar}><Button variant={selectedContract ? 'secondary' : 'primary'} icon={Plus} onClick={() => {
                setContractForm({
                  tipo: 'contrato_gestao',
                  status_vigencia: 'vigente',
                  vigencia_inicio: '',
                  vigencia_fim: '',
                  valor_global: 0,
                  valor_mensal: 0,
                  entidade: '',
                  gestor_responsavel: '',
                });
                setShowContractModal(true);
              }}>Novo Contrato ou Convênio</Button></Se>
          </div>
        </div>

        {selectedContract && (
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
            <Button variant="ghost" size="sm" icon="chevron-left" type="button" id="voltar-aos-instrumentos" onClick={() => {
                setSelectedContractId('');
                requestAnimationFrame(() => document.getElementById(`instrumento-${selectedContract.id}`)?.focus());
              }}>
              Voltar aos instrumentos
            </Button>
            <LogoEntidade entidade={selectedContract.entidade} className="h-14 max-w-44 shrink-0" />
            <span className="min-w-0 break-words text-sm font-semibold text-ink">{selectedContract.titulo}</span>
          </div>
        )}

        {selectedContract ? (
          <div>
            {/* Sub-tabs inside selected contract */}
            <div className="px-5 pt-2 border-b border-line bg-surface-sunken/30 flex items-center justify-between flex-wrap gap-2">
              <div className="py-2 min-w-0">
                <Tabs variant="segmented" value={activeSubTab} onChange={(id) => setActiveSubTab(id as typeof activeSubTab)} items={[
                  { id: 'visao_geral', label: 'Visão geral' },
                  { id: 'termo_referencia', label: 'Termo de Referência', count: tr ? 1 : undefined },
                  { id: 'aditivos', label: 'Termos aditivos', count: aditivos.length },
                  { id: 'apostilamentos', label: 'Apostilamentos', count: apostilamentos.length },
                  { id: 'plano_trabalho', label: 'Plano e lotes' },
                  { id: 'metas', label: 'Metas do plano', count: selectedContract.meta_itens?.length },
                  { id: 'competencias', label: 'Meses de competência', count: contractCompetencias.length },
                ]} />
              </div>

              <div className="flex items-center gap-1.5 py-1">
                <Se ok={podeEditar}><Button variant="secondary" size="sm" icon={Edit3} onClick={() => {
                    setContractForm(selectedContract);
                    setShowContractModal(true);
                  }}>Editar Contrato</Button></Se>
                {contracts.length > 1 && (
                  <Se ok={podeEditar}><IconButton size="sm" icon={Trash2} label="Excluir contrato" className="!text-danger" onClick={() => handleDeleteContract(selectedContract.id)} /></Se>
                )}
              </div>
            </div>

            {/* TAB 1: VISÃO GERAL */}
            {activeSubTab === 'visao_geral' && (
              <div className="p-6 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  <div className="p-4 rounded-md bg-surface-sunken border border-line/80 space-y-2">
                    <span className="text-[11px] uppercase font-bold text-ink-muted tracking-wider">
                      Identificação & Processo
                    </span>
                    <h3 className="text-base font-bold text-ink">
                      {selectedContract.titulo}
                    </h3>
                    <p className="text-xs text-ink-muted font-mono">
                      Processo: {selectedContract.numero_processo}
                    </p>
                    <div className="pt-2 flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-accent-soft text-accent-ink capitalize">
                        {(selectedContract.tipo || 'contrato_gestao').replace('_', ' ')}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-success-soft text-success uppercase">
                        {selectedContract.status_vigencia || 'vigente'}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 rounded-md bg-surface-sunken border border-line/80 space-y-2">
                    <span className="text-[11px] uppercase font-bold text-ink-muted tracking-wider">
                      Entidade & Gestor Responsável
                    </span>
                    <div>
                      <span className="text-xs text-ink-muted block">Contratada / Parceira:</span>
                      <span className="text-sm font-bold text-ink">
                        {selectedContract.entidade || 'Não informada'}
                      </span>
                      {selectedContract.cnpj && (
                        <span className="text-xs font-mono text-ink-muted block">
                          CNPJ: {selectedContract.cnpj}
                        </span>
                      )}
                    </div>
                    <div className="pt-1">
                      <span className="text-xs text-ink-muted block">Fiscal / Gestor SMS:</span>
                      <span className="text-xs font-semibold text-ink">
                        {selectedContract.gestor_responsavel || 'A confirmar'}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 rounded-md bg-surface-sunken border border-line/80 space-y-2">
                    <span className="text-[11px] uppercase font-bold text-ink-muted tracking-wider">
                      Valores Contratuais (R$)
                    </span>
                    <div>
                      <span className="text-xs text-ink-muted block">Valor Global Vigente:</span>
                      <span className="text-base font-extrabold text-success">
                        {formatCurrency(selectedContract.valor_global)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-ink-muted block">Repasse Mensal Médio:</span>
                      <span className="text-sm font-bold text-ink">
                        {formatCurrency(selectedContract.valor_mensal)}
                      </span>
                    </div>
                  </div>
                </div>

                {selectedContract.campos_pendentes?.length ? (
                  <p className="p-3 rounded-md bg-warning-soft text-warning text-xs font-semibold" role="note">
                    Há dados deste instrumento ainda não cadastrados. Use “Editar Contrato” para completar o que aparece como “A confirmar”.
                  </p>
                ) : null}

                {/* Vigência & Timeline */}
                <div className="p-5 rounded-lg bg-accent-soft border border-accent-ink/70 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className="w-5 h-5 text-accent-ink" />
                      <h4 className="text-sm font-bold text-ink">
                        Vigência Contratual
                      </h4>
                    </div>
                    <div className="text-xs font-semibold text-ink">
                      {daysLeft === null ? (
                        <span className="text-ink-muted">Vigência a confirmar</span>
                      ) : daysLeft > 0 ? (
                        <span>Restam <strong>{daysLeft} dias</strong> de vigência</span>
                      ) : daysLeft === 0 ? (
                        <span>Vigência encerra hoje</span>
                      ) : (
                        <span className="text-danger">Vigência expirada</span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="p-3 bg-surface rounded-md border border-line">
                      <span className="text-ink-muted block text-[11px]">Data de Início</span>
                      <span className="text-sm font-bold text-ink">
                        {formatDate(selectedContract.vigencia_inicio)}
                      </span>
                    </div>
                    <div className="p-3 bg-surface rounded-md border border-line">
                      <span className="text-ink-muted block text-[11px]">Data de Término</span>
                      <span className="text-sm font-bold text-ink">
                        {formatDate(selectedContract.vigencia_fim)}
                      </span>
                    </div>
                  </div>

                  {selectedContract.documento_referencia && (
                    <div className="text-xs text-ink-muted pt-1">
                      <span className="font-semibold">Documento Base:</span> {selectedContract.documento_referencia}
                    </div>
                  )}
                </div>
                <ProfissionaisEnquadrados contratoId={selectedContract.id} />
              </div>
            )}

            {/* TAB 2: TERMO DE REFERÊNCIA (TR) */}
            {activeSubTab === 'termo_referencia' && (
              <div className="p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <ScrollText className="w-5 h-5 text-accent-ink" />
                      <h3 className="text-base font-bold text-ink">
                        Termo de Referência (TR) da Contratação
                      </h3>
                      {tr && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-success-soft text-success">
                          Vigente & Aprovado
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted">
                      Documento técnico preliminar que estabelece as bases da contratação pública, diretrizes operacionais, obrigações e matriz de risco.
                    </p>
                  </div>

                  <Se ok={podeEditar}><Button size="sm" icon={Edit3} className="shrink-0" onClick={() => {
                      setTrForm(tr || {
                        numero_tr: `TR nº ${new Date().getFullYear()}`,
                        responsavel_elaboracao: 'Comissão Especial de Planejamento da SMS',
                        data_aprovacao: new Date().toISOString().split('T')[0],
                      });
                      setShowTrModal(true);
                    }}>{tr ? 'Editar Termo de Referência' : 'Cadastrar Termo de Referência'}</Button></Se>
                </div>

                {tr ? (
                  <div className="space-y-4">
                    {/* Header info card */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="p-4 bg-surface-sunken rounded-md border border-line">
                        <span className="text-[10px] font-bold uppercase text-ink-subtle block">Número do TR</span>
                        <span className="text-sm font-bold text-accent-ink font-mono">
                          {tr.numero_tr}
                        </span>
                      </div>
                      <div className="p-4 bg-surface-sunken rounded-md border border-line">
                        <span className="text-[10px] font-bold uppercase text-ink-subtle block">Data de Aprovação</span>
                        <span className="text-sm font-bold text-ink">
                          {formatDate(tr.data_aprovacao)}
                        </span>
                      </div>
                      <div className="p-4 bg-surface-sunken rounded-md border border-line">
                        <span className="text-[10px] font-bold uppercase text-ink-subtle block">Elaboração Técnica</span>
                        <span className="text-xs font-semibold text-ink wrap-anywhere block">
                          {tr.responsavel_elaboracao || 'SMS Ubatuba'}
                        </span>
                      </div>
                    </div>

                    {/* Content panels */}
                    <div className="space-y-3 text-xs">
                      <div className="p-4 bg-surface rounded-md border border-line space-y-1">
                        <span className="font-bold text-ink text-xs block">
                          1. Objeto Detalhado da Contratação
                        </span>
                        <p className="text-ink-muted leading-relaxed whitespace-pre-wrap">
                          {tr.objeto_detalhado || 'Objeto não detalhado.'}
                        </p>
                      </div>

                      <div className="p-4 bg-surface rounded-md border border-line space-y-1">
                        <span className="font-bold text-ink text-xs block">
                          2. Justificativa e Interesse Público
                        </span>
                        <p className="text-ink-muted leading-relaxed whitespace-pre-wrap">
                          {tr.justificativa_interesse_publico || 'Justificativa não informada.'}
                        </p>
                      </div>

                      <div className="p-4 bg-surface rounded-md border border-line space-y-1">
                        <span className="font-bold text-ink text-xs block">
                          3. Diretrizes Operacionais e Atendimento Humanizado
                        </span>
                        <p className="text-ink-muted leading-relaxed whitespace-pre-wrap">
                          {tr.diretrizes_atendimento || 'Diretrizes não informadas.'}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="p-4 bg-surface rounded-md border border-line space-y-1">
                          <span className="font-bold text-ink text-xs block">
                            4. Critérios de Avaliação & SLAs
                          </span>
                          <p className="text-ink-muted leading-relaxed whitespace-pre-wrap">
                            {tr.criterios_avaliacao || 'Critérios não informados.'}
                          </p>
                        </div>

                        <div className="p-4 bg-surface rounded-md border border-line space-y-1">
                          <span className="font-bold text-ink text-xs block">
                            5. Matriz de Riscos & Contingências
                          </span>
                          <p className="text-ink-muted leading-relaxed whitespace-pre-wrap">
                            {tr.matriz_riscos || 'Matriz de riscos não cadastrada.'}
                          </p>
                        </div>
                      </div>

                      {tr.link_documento && (
                        <div className="p-3 bg-accent-soft rounded-md border border-accent-ink/30 flex items-center justify-between">
                          <span className="font-semibold text-accent-ink">
                            Documento Oficial Completo Publicado:
                          </span>
                          <a
                            href={tr.link_documento}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-accent-ink hover:underline"
                          >
                            <span>Acessar Diário Oficial</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-12 text-center bg-surface-sunken rounded-lg border border-line">
                    <ScrollText className="w-10 h-10 text-ink-subtle mx-auto mb-2" />
                    <p className="text-sm font-bold text-ink">
                      Nenhum Termo de Referência cadastrado para este contrato.
                    </p>
                    <p className="text-xs text-ink-muted max-w-md mx-auto mt-1 mb-4">
                      O Termo de Referência documenta o planejamento da contratação, objeto, diretrizes e matriz de riscos.
                    </p>
                    <Se ok={podeEditar}><Button onClick={() => {
                        setTrForm({
                          numero_tr: `TR nº 14/2024 - SMS Ubatuba`,
                          responsavel_elaboracao: 'Comissão Especial de Planejamento da SMS',
                          data_aprovacao: new Date().toISOString().split('T')[0],
                        });
                        setShowTrModal(true);
                      }}>
                      Cadastrar Termo de Referência
                    </Button></Se>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: TERMOS ADITIVOS */}
            {activeSubTab === 'aditivos' && (
              <div className="p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <FileSignature className="w-5 h-5 text-accent-ink" />
                      <h3 className="text-base font-bold text-ink">
                        Termos Aditivos Contratuais (Alterações Bilaterais)
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-accent-soft text-accent-ink">
                        {aditivos.length} Aditivo{aditivos.length !== 1 ? 's' : ''}
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted">
                      Instrumentos formais bilaterais para prorrogação de prazo, acréscimos/supressões de valor ou alterações qualitativas do objeto, com prévio parecer jurídico.
                    </p>
                  </div>

                  <Se ok={podeEditar}><Button size="sm" icon={Plus} className="shrink-0" onClick={() => {
                      setAditivoForm({
                        numero: `${aditivos.length + 1}º Termo Aditivo`,
                        tipo: 'prorrogacao_vigencia',
                        data_assinatura: new Date().toISOString().split('T')[0],
                        vigencia_inicio: new Date().toISOString().split('T')[0],
                        valor_acrescimo: 0,
                        valor_supressao: 0,
                        novo_valor_global: selectedContract.valor_global ?? undefined,
                        novo_valor_mensal: selectedContract.valor_mensal ?? undefined,
                      });
                      setShowAditivoModal(true);
                    }}>Novo Termo Aditivo</Button></Se>
                </div>

                {aditivos.length > 0 ? (
                  <div className="space-y-3">
                    {aditivos.map((aditivo) => (
                      <div
                        key={aditivo.id}
                        className="p-5 ma-card space-y-3 hover:border-accent-ink/30 transition"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line pb-3">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-ink">
                              {aditivo.numero}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-accent-soft text-accent-ink uppercase">
                              {aditivo.tipo.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-ink-muted">
                            <span>Assinado em: <strong>{formatDate(aditivo.data_assinatura)}</strong></span>
                            <Se ok={podeEditar}><IconButton size="sm" icon={Trash2} label="Excluir Aditivo" className="!text-danger" onClick={() => handleDeleteAditivo(aditivo.id)} /></Se>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                          {aditivo.vigencia_fim && (
                            <div className="p-2.5 bg-surface-sunken rounded-md">
                              <span className="text-[10px] text-ink-subtle block font-bold uppercase">Nova Vigência Final</span>
                              <span className="font-bold text-accent-ink text-sm">
                                {formatDate(aditivo.vigencia_fim)}
                              </span>
                            </div>
                          )}

                          {aditivo.valor_acrescimo !== undefined && aditivo.valor_acrescimo > 0 && (
                            <div className="p-2.5 bg-surface-sunken rounded-md">
                              <span className="text-[10px] text-ink-subtle block font-bold uppercase">Acréscimo de Valor</span>
                              <span className="font-bold text-success text-sm">
                                + {formatCurrency(aditivo.valor_acrescimo)}
                              </span>
                            </div>
                          )}

                          {aditivo.novo_valor_global !== undefined && aditivo.novo_valor_global > 0 && (
                            <div className="p-2.5 bg-surface-sunken rounded-md">
                              <span className="text-[10px] text-ink-subtle block font-bold uppercase">Novo Valor Global</span>
                              <span className="font-bold text-ink text-sm">
                                {formatCurrency(aditivo.novo_valor_global)}
                              </span>
                            </div>
                          )}

                          {aditivo.novo_valor_mensal !== undefined && aditivo.novo_valor_mensal > 0 && (
                            <div className="p-2.5 bg-surface-sunken rounded-md">
                              <span className="text-[10px] text-ink-subtle block font-bold uppercase">Novo Repasse Mensal</span>
                              <span className="font-bold text-ink text-sm">
                                {formatCurrency(aditivo.novo_valor_mensal)}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="text-xs text-ink leading-relaxed bg-surface-sunken/70 p-3 rounded-md border border-line">
                          <span className="font-bold block mb-0.5">Objeto / Justificativa da Alteração:</span>
                          <span>{aditivo.objeto_justificativa}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-[11px] text-ink-muted pt-1">
                          {aditivo.parecer_juridico && (
                            <span>⚖️ Parecer Jurídico: <strong>{aditivo.parecer_juridico}</strong></span>
                          )}
                          {aditivo.publicacao_diario && (
                            <span>📰 Publicação: <strong>{aditivo.publicacao_diario}</strong></span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-10 text-center bg-surface-sunken rounded-lg border border-line">
                    <p className="text-xs text-ink-muted">
                      Nenhum Termo Aditivo cadastrado para este contrato.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: TERMOS DE APOSTILAMENTO */}
            {activeSubTab === 'apostilamentos' && (
              <div className="p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <BookmarkCheck className="w-5 h-5 text-warning" />
                      <h3 className="text-base font-bold text-ink">
                        Termos de Apostilamento (Apostilas Unilaterais)
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-warning-soft text-warning">
                        {apostilamentos.length} Apostilamento{apostilamentos.length !== 1 ? 's' : ''}
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted">
                      Instrumentos administrativos (Art. 136, Lei 14.133/2021) para anotações unilaterais sem alteração substancial: reajuste de preços por índice, repactuações ou dotação orçamentária.
                    </p>
                  </div>

                  <Se ok={podeEditar}><Button size="sm" icon={Plus} className="shrink-0" onClick={() => {
                      setApostilamentoForm({
                        numero: `Apostilamento nº 0${apostilamentos.length + 1}/${new Date().getFullYear()}`,
                        tipo: 'reajuste_indice',
                        data_emissao: new Date().toISOString().split('T')[0],
                        indice_reajuste: 'IPCA/IBGE',
                        percentual_reajuste: 4.5,
                        impacto_financeiro_mensal: 0,
                      });
                      setShowApostilamentoModal(true);
                    }}>Novo Termo de Apostilamento</Button></Se>
                </div>

                {apostilamentos.length > 0 ? (
                  <div className="space-y-3">
                    {apostilamentos.map((ap) => (
                      <div
                        key={ap.id}
                        className="p-5 ma-card space-y-3 hover:border-warning/30 transition"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line pb-3">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-ink">
                              {ap.numero}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-warning-soft text-warning uppercase">
                              {ap.tipo.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-ink-muted">
                            <span>Registrado em: <strong>{formatDate(ap.data_emissao)}</strong></span>
                            <Se ok={podeEditar}><IconButton size="sm" icon={Trash2} label="Excluir Apostilamento" className="!text-danger" onClick={() => handleDeleteApostilamento(ap.id)} /></Se>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                          {ap.indice_reajuste && (
                            <div className="p-2.5 bg-surface-sunken rounded-md">
                              <span className="text-[10px] text-ink-subtle block font-bold uppercase">Índice / Parâmetro</span>
                              <span className="font-bold text-ink">
                                {ap.indice_reajuste} {ap.percentual_reajuste ? `(${ap.percentual_reajuste}%)` : ''}
                              </span>
                            </div>
                          )}

                          {ap.impacto_financeiro_mensal !== undefined && ap.impacto_financeiro_mensal > 0 && (
                            <div className="p-2.5 bg-surface-sunken rounded-md">
                              <span className="text-[10px] text-ink-subtle block font-bold uppercase">Impacto Mensal Adicionado</span>
                              <span className="font-bold text-success text-sm">
                                + {formatCurrency(ap.impacto_financeiro_mensal)}
                              </span>
                            </div>
                          )}

                          {ap.responsavel_registro && (
                            <div className="p-2.5 bg-surface-sunken rounded-md">
                              <span className="text-[10px] text-ink-subtle block font-bold uppercase">Setor / Responsável</span>
                              <span className="font-semibold text-ink wrap-anywhere block">
                                {ap.responsavel_registro}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="text-xs text-ink leading-relaxed bg-surface-sunken/70 p-3 rounded-md border border-line">
                          <span className="font-bold block mb-0.5">Descrição da Ocorrência Registrada:</span>
                          <span>{ap.descricao}</span>
                        </div>

                        {ap.dotacao_orcamentaria && (
                          <div className="text-[11px] text-ink-muted font-mono">
                            💼 {ap.dotacao_orcamentaria}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-10 text-center bg-surface-sunken rounded-lg border border-line">
                    <p className="text-xs text-ink-muted">
                      Nenhum Termo de Apostilamento registrado para este contrato.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: PLANO DE TRABALHO & LOTES */}
            {activeSubTab === 'plano_trabalho' && (
              <div className="p-6 space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-ink mb-3">
                    Lotes Operacionais e Áreas de Atuação
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {selectedContract.lots?.map((lot) => (
                      <div
                        key={lot.id}
                        className="p-4 rounded-md bg-surface-sunken border border-line"
                      >
                        <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-accent-soft text-accent-ink">
                          Lote {lot.numero}
                        </span>
                        <h4 className="text-xs font-bold text-ink mt-1">
                          {lot.area}
                        </h4>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 pt-3 border-t border-line">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-ink">
                        Diretrizes e Escopo do Plano de Trabalho
                      </h3>
                      <p className="text-xs text-ink-muted">
                        Orientações técnicas, metodológicas e parâmetros de cumprimento das ações
                      </p>
                    </div>
                    {!editingPlanoText ? (
                      <Se ok={podeEditar}><Button variant="ghost" size="sm" icon={Edit3} onClick={() => setEditingPlanoText(true)}>Editar Diretrizes</Button></Se>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Button variant="ghost" size="sm" onClick={() => setEditingPlanoText(false)}>
                          Cancelar
                        </Button>
                        <Button size="sm" onClick={handleSavePlanoText} disabled={loading}>
                          Salvar Diretrizes
                        </Button>
                      </div>
                    )}
                  </div>

                  {editingPlanoText ? (
                    <Textarea aria-label="Diretrizes do plano de trabalho" rows={6} value={planoTextDraft}
                      onChange={(e) => setPlanoTextDraft(e.target.value)}
                      placeholder="Descreva as atribuições, obrigações e diretrizes operacionais do plano de trabalho..."
                      />
                  ) : (
                    <div className="p-4 bg-surface-sunken/80 rounded-md border border-line text-xs text-ink leading-relaxed whitespace-pre-wrap">
                      {selectedContract.plano_trabalho || 'Nenhum plano de trabalho cadastrado.'}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 6: METAS DO PLANO DE TRABALHO */}
            {activeSubTab === 'metas' && (
              <div className="p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-ink">
                      Metas Contratuais do Plano de Trabalho
                    </h3>
                    <p className="text-xs text-ink-muted">
                      Atividades e quotas de referência por Cargo aplicadas automaticamente aos vínculos do contrato.
                    </p>
                  </div>
                  <Se ok={podeEditar}><Button size="sm" icon={Plus} className="shrink-0" onClick={() => {
                      setEditandoMetaId(null);
                      setMetaForm({
                        codigo_atividade: '',
                        descricao_atividade: '',
                        natureza: 'individual',
                        periodicidade: 'semanal',
                        quantidade_referencia: '',
                        ordem: (selectedContract.meta_itens?.length || 0) + 1,
                        cargo_id: cargos[0]?.id,
                      });
                      setShowMetaModal(true);
                    }}>Adicionar Meta ao Plano</Button></Se>
                </div>

                <div className="border border-line rounded-md">
                  <Table>
                    <thead className="bg-surface-sunken text-ink-muted border-b border-line">
                      <tr>
                        <th className="p-3 font-semibold">Código</th>
                        <th className="p-3 font-semibold">Descrição da Atividade</th>
                        <th className="p-3 font-semibold">Cargo</th>
                        <th className="p-3 font-semibold">Natureza</th>
                        <th className="p-3 font-semibold">Periodicidade</th>
                        <th className="p-3 font-semibold text-right">Quota Referência</th>
                        <th className="p-3 font-semibold text-center">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line text-ink">
                      {selectedContract.meta_itens && selectedContract.meta_itens.length > 0 ? (
                        selectedContract.meta_itens.map((meta) => (
                          <tr key={meta.id} className="hover:bg-surface-sunken/50 transition">
                            <td className="p-3 font-mono font-bold text-accent-ink">
                              {meta.codigo_atividade}
                            </td>
                            <td className="p-3 font-medium">
                              {meta.descricao_atividade}
                            </td>
                            <td className="p-3 font-semibold text-ink">
                              {meta.cargo_nome ? (
                                <span className="inline-flex items-center gap-1 text-ink">
                                  <Briefcase className="w-3 h-3 text-ink-subtle" />
                                  {meta.cargo_nome}
                                </span>
                              ) : (
                                'Geral'
                              )}
                            </td>
                            <td className="p-3 capitalize">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-surface-sunken text-ink">
                                {meta.natureza}
                              </span>
                            </td>
                            <td className="p-3 capitalize text-ink-muted">
                              {meta.periodicidade}
                            </td>
                            <td className="p-3 font-bold text-right font-mono text-success">
                              {meta.quantidade_referencia !== null ? meta.quantidade_referencia : 'Sem quota'}
                            </td>
                            <td className="p-3 text-center whitespace-nowrap">
                              <Se ok={podeEditar}><IconButton size="sm" icon={Edit3} label="Editar meta do plano" onClick={() => {
                                  setEditandoMetaId(meta.id);
                                  setMetaForm({
                                    cargo_id: meta.cargo_id || undefined,
                                    codigo_atividade: meta.codigo_atividade,
                                    descricao_atividade: meta.descricao_atividade,
                                    natureza: 'individual',
                                    periodicidade: meta.periodicidade === 'mensal' ? 'mensal' : 'semanal',
                                    quantidade_referencia: meta.quantidade_referencia != null ? String(meta.quantidade_referencia) : '',
                                    ordem: meta.ordem || 1,
                                  });
                                  setShowMetaModal(true);
                                }} /></Se>
                              <Se ok={podeEditar}><IconButton size="sm" icon={Trash2} label="Excluir meta do plano" className="!text-danger" onClick={() => handleDeleteMetaItem(meta.id)} /></Se>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={7} className="p-6 text-center text-ink-subtle">
                            Nenhuma meta cadastrada neste plano de trabalho.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </Table>
                </div>
              </div>
            )}

            {/* TAB 7: MESES DE COMPETÊNCIA */}
            {activeSubTab === 'competencias' && (
              <div className="p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-ink">
                      Meses de Competência de {selectedContract.titulo}
                    </h3>
                    <p className="text-xs text-ink-muted">
                      Crie meses para este contrato para gerenciar profissionais e registrar a produção semanal.
                    </p>
                  </div>
                  <Se ok={podeCriarComp}><Button size="sm" icon={Plus} className="shrink-0" onClick={() => setShowCompModal(true)}>Nova Competência para este Contrato</Button></Se>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {contractCompetencias.map((comp) => {
                    const isAberta = comp.estado === 'aberta';
                    const isEncerrada = comp.estado === 'encerrada';

                    return (
                      <div
                        key={comp.id}
                        className="p-5 ma-card hover:border-accent-ink/30 transition flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-base font-extrabold text-ink">
                              {comp.nome}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
 isAberta
 ?'bg-success-soft text-success border border-success/30'
 : isEncerrada
 ?'bg-surface-sunken text-ink border border-line'
 :'bg-warning-soft text-warning border border-warning/30'
 }`}
                            >
                              {comp.estado.replace('_', ' ')}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y border-line mb-3">
                            <div>
                              <span className="text-[10px] text-ink-subtle block uppercase font-bold">
                                Profissionais
                              </span>
                              <span className="text-sm font-bold text-ink">
                                {comp.total_profissionais || 0}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-ink-subtle block uppercase font-bold">
                                Vínculos Ativos
                              </span>
                              <span className="text-sm font-bold text-ink">
                                {comp.total_vinculos || 0}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2 pt-2">
                          <Button variant="dark" iconRight={ArrowRight} className="w-full" onClick={() => onSelectCompetencia(comp.id)}>Abrir no Acompanhamento</Button>

                          <div className="flex items-center justify-between gap-2 pt-1">
                            <Se ok={podeCriarComp}><Button variant="secondary" size="sm" icon={Copy} className="flex-1" onClick={() => {
                                setCopyTargetId(comp.id);
                                const otherComps = competencias.filter((c) => c.id !== comp.id);
                                if (otherComps.length > 0) setCopySourceId(otherComps[0].id);
                                setShowCopyModal(true);
                              }} title="Copiar vínculos do mês anterior">Copiar Vínculos</Button></Se>

                            <Se ok={podeGerirComp}><Button variant="secondary" size="sm" className="flex-1" onClick={() => {
                                setStatusModalComp(comp);
                                setTargetStatus(isAberta ? 'encerrada' : 'aberta');
                              }}>{isAberta ? <Lock className="w-3 h-3 text-warning" /> : <Unlock className="w-3 h-3 text-success" />} <span>{isAberta ? 'Encerrar' : isEncerrada ? 'Reabrir' : 'Abrir Mês'}</span></Button></Se>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <section aria-label="Seleção de contratos e convênios" className="p-5">
            {contracts.length === 0 ? (
              <p className="py-8 text-center text-sm text-ink-muted">Nenhum contrato ou convênio cadastrado.</p>
            ) : (
              <div className="grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {contracts.map((contract) => {
                  const Icon = contract.tipo === 'convenio' ? Users : FileSignature;
                  return (
                    <button
                      type="button"
                      key={contract.id}
                      id={`instrumento-${contract.id}`}
                      title={contract.titulo}
                      onClick={() => {
                        setActiveSubTab('visao_geral');
                        setEditingPlanoText(false);
                        setSelectedContractId(contract.id);
                        requestAnimationFrame(() => document.getElementById('voltar-aos-instrumentos')?.focus());
                      }}
                      className="group relative isolate flex h-full min-h-56 min-w-0 flex-col items-start overflow-hidden ma-card !p-5 text-left hover:border-accent-ink focus-visible:outline-2 focus-visible:outline-accent-ink motion-safe:transition motion-safe:hover:-translate-y-0.5"
                    >
                      <Icon aria-hidden="true" className="pointer-events-none absolute -right-4 -top-5 -z-10 size-32 -rotate-12 text-accent-ink opacity-[0.06]" />
                      <span className="flex items-center gap-2 text-xs font-semibold text-accent-ink">
                        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft">
                          <Icon aria-hidden="true" className="size-5" />
                        </span>
                        {instrumentTypes[contract.tipo || 'contrato_gestao'] || 'Instrumento'}
                      </span>
                      <LogoEntidade entidade={contract.entidade} className="mt-3 h-16 max-w-full" />
                      <span className="my-3 block break-words text-base font-bold leading-snug text-ink">{contract.titulo}</span>
                      {contract.numero_processo && (
                        <span className="break-words text-xs text-ink-muted">{/^processo\b/i.test(contract.numero_processo) ? contract.numero_processo : `Processo ${contract.numero_processo}`}</span>
                      )}
                      <span className="mt-auto flex w-full items-center justify-between pt-4 text-sm font-semibold text-accent-ink">
                        Abrir instrumento <ArrowRight aria-hidden="true" className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* MODAL 1: CONTRATO (CRIAR / EDITAR) */}
      {showContractModal && (
        <Modal title={<>{contractForm.id ? 'Editar Contrato ou Convênio' : 'Cadastrar Novo Contrato / Convênio'}</>} size="md" onClose={() => setShowContractModal(false)}>
<form onSubmit={handleSaveContract} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select label="Tipo de Instrumento *" value={contractForm.tipo || 'contrato_gestao'} onChange={(e) => setContractForm({ ...contractForm, tipo: e.target.value as any })}>
<option value="contrato_gestao">Contrato de Gestão (OSS)</option>
                    <option value="convenio">Convênio Municipal / SUS</option>
                    <option value="termo_parceria">Termo de Parceria (OSCIP)</option>
                    <option value="contrato_servico">Contrato de Prestação de Serviços</option>
</Select>

                <Select label="Status de Vigência *" value={contractForm.status_vigencia || 'vigente'} onChange={(e) => setContractForm({ ...contractForm, status_vigencia: e.target.value as any })}>
<option value="vigente">Vigente (Ativo)</option>
                    <option value="em_renovacao">Em Renovação / Termo Aditivo</option>
                    <option value="encerrado">Encerrado</option>
</Select>
              </div>

              <Input label="Número / Processo Administrativo *" type="text" required placeholder="Ex: Contrato 69/2025 - Processo Adm. 142/2025" value={contractForm.numero_processo || ''} onChange={(e) => setContractForm({ ...contractForm, numero_processo: e.target.value })} />

              <Input label="Título / Objeto do Contrato *" type="text" required placeholder="Ex: Gestão e Operacionalização da Atenção Básica e Especializada de Ubatuba" value={contractForm.titulo || ''} onChange={(e) => setContractForm({ ...contractForm, titulo: e.target.value })} />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Entidade Contratada / Parceira" type="text" placeholder="Ex: Instituto de Saúde Pública / Organização Social" value={contractForm.entidade || ''} onChange={(e) => setContractForm({ ...contractForm, entidade: e.target.value })} />

                <Input label="CNPJ da Contratada" className="font-mono" type="text" placeholder="00.000.000/0000-00" value={contractForm.cnpj || ''} onChange={(e) => setContractForm({ ...contractForm, cnpj: e.target.value })} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Início da Vigência *" type="date" required value={contractForm.vigencia_inicio || ''} onChange={(e) => setContractForm({ ...contractForm, vigencia_inicio: e.target.value })} />

                <Input label="Término da Vigência *" type="date" required value={contractForm.vigencia_fim || ''} onChange={(e) => setContractForm({ ...contractForm, vigencia_fim: e.target.value })} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Valor Global Vigente (R$)" className="font-mono" type="number" step="0.01" min="0" placeholder="Ex: 28450000.00" value={contractForm.valor_global || ''} onChange={(e) => setContractForm({ ...contractForm, valor_global: parseFloat(e.target.value) || 0 })} />

                <Input label="Repasse Mensal Médio (R$)" className="font-mono" type="number" step="0.01" min="0" placeholder="Ex: 2370833.33" value={contractForm.valor_mensal || ''} onChange={(e) => setContractForm({ ...contractForm, valor_mensal: parseFloat(e.target.value) || 0 })} />
              </div>

              <Input label="Fiscal / Gestor Técnico do Contrato (SMS)" type="text" placeholder="Ex: Coordenação de Planejamento e Controle / SMS Ubatuba" value={contractForm.gestor_responsavel || ''} onChange={(e) => setContractForm({ ...contractForm, gestor_responsavel: e.target.value })} />

              <Input label="Documento Técnico de Referência" type="text" placeholder="Ex: Termo de Referência SMS Ubatuba - Anexo de Metas Quantitativas" value={contractForm.documento_referencia || ''} onChange={(e) => setContractForm({ ...contractForm, documento_referencia: e.target.value })} />

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-line">
                <Button variant="secondary" type="button" onClick={() => setShowContractModal(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={loading}>{loading ? 'Salvando...' : 'Salvar Contrato / Convênio'}</Button>
              </div>
            </form>
</Modal>
      )}

      {/* MODAL 2: TERMO DE REFERÊNCIA (TR) */}
      {showTrModal && selectedContract && (
        <Modal title="Cadastrar / Atualizar Termo de Referência (TR)" size="lg" onClose={() => setShowTrModal(false)}>
<form onSubmit={handleSaveTr} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input label="Número de Identificação do TR *" fieldClassName="sm:col-span-2" className="font-mono" type="text" required placeholder="Ex: TR nº 14/2024 - SMS Ubatuba" value={trForm.numero_tr || ''} onChange={(e) => setTrForm({ ...trForm, numero_tr: e.target.value })} />

                <Input label="Data de Aprovação" type="date" value={trForm.data_aprovacao || ''} onChange={(e) => setTrForm({ ...trForm, data_aprovacao: e.target.value })} />
              </div>

              <Input label="Comissão / Responsável Técnico pela Elaboração" type="text" placeholder="Ex: Comissão Especial de Gestão e Planejamento da SMS Ubatuba" value={trForm.responsavel_elaboracao || ''} onChange={(e) => setTrForm({ ...trForm, responsavel_elaboracao: e.target.value })} />

              <Textarea label="Objeto Detalhado da Contratação" rows={3} placeholder="Detalhamento técnico do objeto a ser executado no âmbito da rede municipal..." value={trForm.objeto_detalhado || ''} onChange={(e) => setTrForm({ ...trForm, objeto_detalhado: e.target.value })} />

              <Textarea label="Justificativa e Interesse Público" rows={2} placeholder="Motivação que justifica a realização do contrato de gestão ou convênio..." value={trForm.justificativa_interesse_publico || ''} onChange={(e) => setTrForm({ ...trForm, justificativa_interesse_publico: e.target.value })} />

              <Textarea label="Diretrizes Operacionais de Atendimento" rows={2} placeholder="Parâmetros de acolhimento humanizado, cobertura ESF, acompanhamento de ACS..." value={trForm.diretrizes_atendimento || ''} onChange={(e) => setTrForm({ ...trForm, diretrizes_atendimento: e.target.value })} />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Textarea label="Critérios de Avaliação & SLAs" rows={2} placeholder="Ex: Cumprimento mínimo de 85% das metas físicas quadrimestrais..." value={trForm.criterios_avaliacao || ''} onChange={(e) => setTrForm({ ...trForm, criterios_avaliacao: e.target.value })} />

                <Textarea label="Matriz de Riscos & Contingências" rows={2} placeholder="Riscos mapeados: absenteísmo, sazonalidade de alta temporada..." value={trForm.matriz_riscos || ''} onChange={(e) => setTrForm({ ...trForm, matriz_riscos: e.target.value })} />
              </div>

              <Input label="Link do Documento Publicado (Diário Oficial)" className="font-mono" type="url" placeholder="https://ubatuba.sp.gov.br/diario-oficial/..." value={trForm.link_documento || ''} onChange={(e) => setTrForm({ ...trForm, link_documento: e.target.value })} />

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-line">
                <Button variant="secondary" type="button" onClick={() => setShowTrModal(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={loading}>{loading ? 'Gravando...' : 'Salvar Termo de Referência'}</Button>
              </div>
            </form>
</Modal>
      )}

      {/* MODAL 3: TERMO ADITIVO */}
      {showAditivoModal && selectedContract && (
        <Modal title="Registrar Novo Termo Aditivo" size="md" onClose={() => setShowAditivoModal(false)}>
<form onSubmit={handleSaveAditivo} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Identificação do Aditivo *" type="text" required placeholder="Ex: 1º Termo Aditivo" value={aditivoForm.numero || ''} onChange={(e) => setAditivoForm({ ...aditivoForm, numero: e.target.value })} />

                <Select label="Tipo de Modificação Bilateral *" value={aditivoForm.tipo || 'prorrogacao_vigencia'} onChange={(e) => setAditivoForm({ ...aditivoForm, tipo: e.target.value as any })}>
<option value="prorrogacao_vigencia">Prorrogação de Prazo de Vigência</option>
                    <option value="acrescimo_valor">Acréscimo de Valor e Metas (+ até 25%)</option>
                    <option value="supressao_valor">Supressão de Valor e Metas (- até 25%)</option>
                    <option value="alteracao_qualitativa">Alteração Qualitativa do Objeto</option>
                    <option value="reequilibrio">Reequilíbrio Econômico-Financeiro (Revisão)</option>
                    <option value="misto">Misto (Prorrogação + Ajuste Financeiro)</option>
</Select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input label="Data da Assinatura *" type="date" required value={aditivoForm.data_assinatura || ''} onChange={(e) => setAditivoForm({ ...aditivoForm, data_assinatura: e.target.value })} />

                <Input label="Início da Vigência do Aditivo" type="date" value={aditivoForm.vigencia_inicio || ''} onChange={(e) => setAditivoForm({ ...aditivoForm, vigencia_inicio: e.target.value })} />

                <Input label="Nova Vigência Final do Contrato" type="date" value={aditivoForm.vigencia_fim || ''} onChange={(e) => setAditivoForm({ ...aditivoForm, vigencia_fim: e.target.value })} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Acréscimo de Valor (R$)" className="font-mono" type="number" step="0.01" min="0" placeholder="0.00" value={aditivoForm.valor_acrescimo || ''} onChange={(e) => setAditivoForm({ ...aditivoForm, valor_acrescimo: parseFloat(e.target.value) || 0 })} />

                <Input label="Novo Valor Global do Contrato (R$)" className="font-mono" type="number" step="0.01" min="0" placeholder="Ex: 29650000.00" value={aditivoForm.novo_valor_global || ''} onChange={(e) => setAditivoForm({ ...aditivoForm, novo_valor_global: parseFloat(e.target.value) || 0 })} />
              </div>

              <Input label="Novo Repasse Mensal (R$)" className="font-mono" type="number" step="0.01" min="0" placeholder="Ex: 2470833.33" value={aditivoForm.novo_valor_mensal || ''} onChange={(e) => setAditivoForm({ ...aditivoForm, novo_valor_mensal: parseFloat(e.target.value) || 0 })} />

              <Textarea label="Objeto e Justificativa Detalhada *" rows={3} required placeholder="Descreva as alterações contratuais pactuadas e a fundamentação fático-jurídica..." value={aditivoForm.objeto_justificativa || ''} onChange={(e) => setAditivoForm({ ...aditivoForm, objeto_justificativa: e.target.value })} />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Parecer Jurídico Prévio" type="text" placeholder="Ex: Parecer PG nº 341/2025" value={aditivoForm.parecer_juridico || ''} onChange={(e) => setAditivoForm({ ...aditivoForm, parecer_juridico: e.target.value })} />

                <Input label="Publicação no Diário Oficial" type="text" placeholder="Ex: Edição 2045 de 18/06/2025" value={aditivoForm.publicacao_diario || ''} onChange={(e) => setAditivoForm({ ...aditivoForm, publicacao_diario: e.target.value })} />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-line">
                <Button variant="secondary" type="button" onClick={() => setShowAditivoModal(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={loading}>{loading ? 'Registrando...' : 'Confirmar e Registrar Aditivo'}</Button>
              </div>
            </form>
</Modal>
      )}

      {/* MODAL 4: TERMO DE APOSTILAMENTO */}
      {showApostilamentoModal && selectedContract && (
        <Modal title="Registrar Termo de Apostilamento (Apostila Unilateral)" size="md" onClose={() => setShowApostilamentoModal(false)}>
<form onSubmit={handleSaveApostilamento} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Número do Apostilamento *" className="font-mono" type="text" required placeholder="Ex: Apostilamento nº 01/2025" value={apostilamentoForm.numero || ''} onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, numero: e.target.value })} />

                <Select label="Tipo de Apostilamento *" value={apostilamentoForm.tipo || 'reajuste_indice'} onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, tipo: e.target.value as any })}>
<option value="reajuste_indice">Reajuste de Preços por Índice Contratual (IPCA/INPC)</option>
                    <option value="repactuacao">Repactuação de Preços (Acordo/Convenção Coletiva)</option>
                    <option value="dotacao_orcamentaria">Atualização de Dotação Orçamentária / Empenho</option>
                    <option value="atualizacao_cadastral">Atualização Cadastral / Conta Bancária</option>
                    <option value="outro">Outro Registro Administrativo Unilateral</option>
</Select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input label="Data da Emissão / Registro *" type="date" required value={apostilamentoForm.data_emissao || ''} onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, data_emissao: e.target.value })} />

                <Input label="Índice Aplicado" type="text" placeholder="Ex: IPCA Acumulado 12m" value={apostilamentoForm.indice_reajuste || ''} onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, indice_reajuste: e.target.value })} />

                <Input label="Percentual (%)" className="font-mono" type="number" step="0.01" placeholder="Ex: 4.51" value={apostilamentoForm.percentual_reajuste || ''} onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, percentual_reajuste: parseFloat(e.target.value) || 0 })} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Impacto Financeiro no Repasse Mensal (R$)" className="font-mono" type="number" step="0.01" min="0" placeholder="Ex: 106924.58" value={apostilamentoForm.impacto_financeiro_mensal || ''} onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, impacto_financeiro_mensal: parseFloat(e.target.value) || 0 })} />

                <Input label="Responsável / Setor Registrador" type="text" placeholder="Ex: Departamento de Finanças / Fundo Municipal de Saúde" value={apostilamentoForm.responsavel_registro || ''} onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, responsavel_registro: e.target.value })} />
              </div>

              <Textarea label="Descrição e Justificativa Administrativa *" rows={3} required placeholder="Descreva a ocorrência registrada na apostila, cláusula contratual de previsão..." value={apostilamentoForm.descricao || ''} onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, descricao: e.target.value })} />

              <Input label="Dotação Orçamentária / Nota de Empenho" className="font-mono" type="text" placeholder="Ex: Dotação 10.301.0012.2045 - Fonte 01.300.0000 - Empenho 2025NE00341" value={apostilamentoForm.dotacao_orcamentaria || ''} onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, dotacao_orcamentaria: e.target.value })} />

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-line">
                <Button variant="secondary" type="button" onClick={() => setShowApostilamentoModal(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={loading}>{loading ? 'Registrando...' : 'Registrar Apostilamento'}</Button>
              </div>
            </form>
</Modal>
      )}

      {/* MODAL 5: ADICIONAR META AO PLANO */}
      {showMetaModal && selectedContract && (
        <Modal title={<>{editandoMetaId ? 'Editar Meta do Plano de Trabalho' : 'Adicionar Meta Contratual ao Plano de Trabalho'}</>} size="md" onClose={() => setShowMetaModal(false)}>
<form onSubmit={handleSaveMetaItem} className="space-y-4">
              {editandoMetaId ? <p className="text-ink-muted">Cargo, natureza e código não mudam na edição. Alterar a descrição atualiza também as competências não encerradas.</p> : null}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select label="Natureza da Meta *" value={metaForm.natureza} disabled={!!editandoMetaId} onChange={(e) => setMetaForm({ ...metaForm, natureza: e.target.value as any })}>
<option value="individual">Individual (Por Profissional)</option>
</Select>

                {metaForm.natureza === 'individual' ? (
                  <Select label="Cargo Vinculado *" value={metaForm.cargo_id || ''} disabled={!!editandoMetaId} onChange={(e) => setMetaForm({ ...metaForm, cargo_id: e.target.value })}>
{cargos.map((cg) => (
                        <option key={cg.id} value={cg.id}>{cg.nome}</option>
                      ))}
</Select>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input label="Código da Atividade *" className="font-mono" type="text" required placeholder="Ex: MED-01" value={metaForm.codigo_atividade} disabled={!!editandoMetaId} onChange={(e) => setMetaForm({ ...metaForm, codigo_atividade: e.target.value })} />

                <Select label="Periodicidade *" value={metaForm.periodicidade} onChange={(e) => setMetaForm({ ...metaForm, periodicidade: e.target.value as any })}>
<option value="semanal">Semanal (S1 a S4)</option>
                    <option value="mensal">Mensal</option>
</Select>

                <Input label="Quota Referência" className="font-mono" type="number" min="0" placeholder="Ex: 80" value={metaForm.quantidade_referencia} onChange={(e) => setMetaForm({ ...metaForm, quantidade_referencia: e.target.value })} />
              </div>

              <Input label="Descrição Detalhada da Atividade *" type="text" required placeholder="Ex: Consultas médicas agendadas e demanda espontânea na Atenção Básica" value={metaForm.descricao_atividade} onChange={(e) => setMetaForm({ ...metaForm, descricao_atividade: e.target.value })} />

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-line">
                <Button variant="secondary" type="button" onClick={() => setShowMetaModal(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={loading}>{loading ? 'Salvando...' : editandoMetaId ? 'Salvar alterações' : 'Adicionar Meta ao Contrato'}</Button>
              </div>
            </form>
</Modal>
      )}

      {/* MODAL 6: NOVA COMPETÊNCIA (4 passos) */}
      {showCompModal && selectedContract && (
        <NovaCompetenciaModal
          contrato={selectedContract}
          onClose={() => setShowCompModal(false)}
          onCreated={(_id, msg) => { setFeedback({ text: msg, type: 'success' }); onRefresh(); }}
        />
      )}

      {/* MODAL 7: COPIAR CONFIGURAÇÃO */}
      {showCopyModal && (
        <Modal title="Copiar Configuração de Vínculos" size="sm" onClose={() => setShowCopyModal(false)}>
<div className="space-y-4">
              <Select label="Mês de Origem (Copiar de quem):" value={copySourceId} onChange={(e) => setCopySourceId(e.target.value)}>
{competencias
                    .filter((c) => c.id !== copyTargetId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome} ({c.estado}) • {c.total_profissionais || 0} profissionais
                      </option>
                    ))}
</Select>

              <div className="p-3 bg-warning-soft rounded-md border border-warning/30 text-[11px] text-warning space-y-1">
                <span className="font-bold block">Garantia Regulatória de Integridade:</span>
                <span>
                  A cópia replica os vínculos, unidades, cargos, carga horária e metas de referência. <strong>Nenhum dado de produção ou saldo do mês anterior é copiado</strong>. O mês de destino inicia com saldo limpo.
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-line">
                <Button variant="secondary" type="button" onClick={() => setShowCopyModal(false)}>
                  Cancelar
                </Button>
                <Button type="button" onClick={handleCopyConfig} disabled={loading}>{loading ? 'Replicando...' : 'Replicar Vínculos'}</Button>
              </div>
            </div>
</Modal>
      )}

      {/* MODAL 8: STATUS DA COMPETÊNCIA */}
      {statusModalComp && (
        <Modal title={<>
              Alterar Estado de  {statusModalComp.nome}</>} size="sm" onClose={() => setStatusModalComp(null)}>
<form onSubmit={handleStatusChange} className="space-y-4">
              <Select label="Novo Estado:" value={targetStatus} onChange={(e) => setTargetStatus(e.target.value)}>
<option value="em_preparacao">Em preparação (Ajustes de vínculos)</option>
                  <option value="aberta">Aberta (Alimentação e acompanhamento ativo)</option>
                  <option value="encerrada">Encerrada (Somente consulta e auditoria)</option>
</Select>

              {statusModalComp.estado === 'encerrada' && targetStatus !== 'encerrada' && (
                <Textarea label="Justificativa Obrigatória para Reabertura:" rows={3} required value={reopenJustificativa} onChange={(e) => setReopenJustificativa(e.target.value)} placeholder="Descreva o motivo formal da reabertura desta competência encerrada..." />
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-line">
                <Button variant="secondary" type="button" onClick={() => setStatusModalComp(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={loading}>{loading ? 'Salvando...' : 'Confirmar Estado'}</Button>
              </div>
            </form>
</Modal>
      )}
    </div>
  );
};

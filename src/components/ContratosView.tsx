import React, { useState, useEffect } from 'react';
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

interface ContratosViewProps {
  contracts: Contract[];
  competencias: Competencia[];
  currentUser: User | null;
  onRefresh: () => void;
  onSelectCompetencia: (id: string) => void;
}

export const ContratosView: React.FC<ContratosViewProps> = ({
  contracts,
  competencias,
  currentUser,
  onRefresh,
  onSelectCompetencia,
}) => {
  const [selectedContractId, setSelectedContractId] = useState<string>(
    contracts[0]?.id || ''
  );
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
  const [metaForm, setMetaForm] = useState<{
    cargo_id?: string;
    tipo_equipe?: string;
    codigo_atividade: string;
    descricao_atividade: string;
    natureza: 'individual' | 'equipe';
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
    if (contracts.length > 0 && !selectedContractId) {
      setSelectedContractId(contracts[0].id);
    }
  }, [contracts]);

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

  const selectedContract = contracts.find((c) => c.id === selectedContractId) || contracts[0];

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

  const formatCurrency = (val?: number) => {
    if (!val && val !== 0) return 'R$ 0,00';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-';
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

    try {
      setLoading(true);
      await api.createContratoMeta(selectedContract.id, {
        ...metaForm,
        cargo_id: metaForm.natureza === 'individual' ? metaForm.cargo_id : null,
        tipo_equipe: metaForm.natureza === 'equipe' ? metaForm.tipo_equipe : null,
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

  const handleCreateCompetencia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContract) return;
    const id = `${newAno}-${String(newMes).padStart(2, '0')}`;
    const nome = `${mesesNomes[newMes - 1]}/${newAno}`;

    try {
      setLoading(true);
      await api.createCompetencia({
        id,
        nome,
        ano: newAno,
        mes: newMes,
        contrato_id: selectedContract.id,
        user_id: currentUser?.id || 'usr-admin',
        user_nome: currentUser?.nome || 'Usuário',
      });
      setFeedback({ text: `Competência ${nome} criada para o contrato!`, type: 'success' });
      setShowCompModal(false);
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
      {/* Top Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Contratos & Convênios
            </span>
            <span className="text-xl font-extrabold text-slate-900 dark:text-white">
              {contracts.length} Cadastrado{contracts.length > 1 ? 's' : ''}
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <ScrollText className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Termos de Referência
            </span>
            <span className="text-xl font-extrabold text-slate-900 dark:text-white">
              {contracts.filter((c) => !!c.termo_referencia).length} Ativo{contracts.filter((c) => !!c.termo_referencia).length > 1 ? 's' : ''}
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
            <FileSignature className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Termos Aditivos
            </span>
            <span className="text-xl font-extrabold text-slate-900 dark:text-white">
              {contracts.reduce((acc, c) => acc + (c.aditivos?.length || 0), 0)} Registrados
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <BookmarkCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Apostilamentos
            </span>
            <span className="text-xl font-extrabold text-slate-900 dark:text-white">
              {contracts.reduce((acc, c) => acc + (c.apostilamentos?.length || 0), 0)} Registrados
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <DollarSign className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Valor Global Ativo
            </span>
            <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate block">
              {formatCurrency(contracts.reduce((acc, c) => acc + (c.valor_global || 0), 0))}
            </span>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs flex items-center justify-between border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
              : 'bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-xs font-bold hover:underline">
            Fechar
          </button>
        </div>
      )}

      {/* Main Container */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {/* Header with Contract Switcher & New Button */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50/50 dark:bg-slate-800/30">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 uppercase">
                Contratos e Convênios
              </span>
              <span className="text-xs text-slate-400">•</span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Instrumentos Jurídicos, Termos de Referência, Aditivos e Apostilamentos
              </span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Gestão Contratual & Regulamentação
            </h2>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => {
                setContractForm({
                  tipo: 'contrato_gestao',
                  status_vigencia: 'vigente',
                  vigencia_inicio: '2025-01-01',
                  vigencia_fim: '2027-12-31',
                  valor_global: 28450000,
                  valor_mensal: 2370833.33,
                  entidade: '',
                  gestor_responsavel: '',
                });
                setShowContractModal(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Novo Contrato ou Convênio</span>
            </button>
          </div>
        </div>

        {/* Contract Selector Tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {contracts.map((c) => {
            const isSelected = c.id === selectedContract?.id;
            return (
              <button
                key={c.id}
                onClick={() => setSelectedContractId(c.id)}
                className={`flex items-center gap-2 py-2.5 px-3.5 text-xs font-bold rounded-t-xl border-b-2 transition whitespace-nowrap ${
                  isSelected
                    ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/20'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/50'
                }`}
              >
                <FileCheck className="w-4 h-4" />
                <span>{c.titulo}</span>
                <span className="px-1.5 py-0.2 rounded text-[10px] font-medium bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {c.numero_processo}
                </span>
              </button>
            );
          })}
        </div>

        {selectedContract ? (
          <div>
            {/* Sub-tabs inside selected contract */}
            <div className="px-5 pt-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/40 flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center space-x-1 sm:space-x-2 overflow-x-auto no-scrollbar">
                {[
                  { id: 'visao_geral', label: 'Visão Geral', icon: Info },
                  { id: 'termo_referencia', label: 'Termo de Referência (TR)', icon: ScrollText, badge: tr ? 'OK' : undefined },
                  { id: 'aditivos', label: 'Termos Aditivos', icon: FileSignature, badge: aditivos.length },
                  { id: 'apostilamentos', label: 'Apostilamentos', icon: BookmarkCheck, badge: apostilamentos.length },
                  { id: 'plano_trabalho', label: 'Plano & Lotes', icon: FileText },
                  { id: 'metas', label: 'Metas do Plano', icon: Target, badge: selectedContract.meta_itens?.length },
                  { id: 'competencias', label: 'Meses de Competência', icon: Calendar, badge: contractCompetencias.length },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = activeSubTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActiveSubTab(item.id as any)}
                      className={`flex items-center gap-1.5 py-2.5 px-3 text-xs font-bold border-b-2 transition whitespace-nowrap ${
                        active
                          ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                          : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                      {item.badge !== undefined && (
                        <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                          item.badge === 'OK'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}>
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 py-1">
                <button
                  onClick={() => {
                    setContractForm(selectedContract);
                    setShowContractModal(true);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Editar Contrato</span>
                </button>
                {contracts.length > 1 && (
                  <button
                    onClick={() => handleDeleteContract(selectedContract.id)}
                    className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition"
                    title="Excluir contrato"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* TAB 1: VISÃO GERAL */}
            {activeSubTab === 'visao_geral' && (
              <div className="p-6 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-2">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                      Identificação & Processo
                    </span>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {selectedContract.titulo}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 font-mono">
                      Processo: {selectedContract.numero_processo}
                    </p>
                    <div className="pt-2 flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 capitalize">
                        {(selectedContract.tipo || 'contrato_gestao').replace('_', ' ')}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 uppercase">
                        {selectedContract.status_vigencia || 'vigente'}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-2">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                      Entidade & Gestor Responsável
                    </span>
                    <div>
                      <span className="text-xs text-slate-500 dark:text-slate-400 block">Contratada / Parceira:</span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {selectedContract.entidade || 'Não informada'}
                      </span>
                      {selectedContract.cnpj && (
                        <span className="text-xs font-mono text-slate-500 block">
                          CNPJ: {selectedContract.cnpj}
                        </span>
                      )}
                    </div>
                    <div className="pt-1">
                      <span className="text-xs text-slate-500 dark:text-slate-400 block">Fiscal / Gestor SMS:</span>
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {selectedContract.gestor_responsavel || 'Coordenação Técnica SMS Ubatuba'}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-2">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                      Valores Contratuais (R$)
                    </span>
                    <div>
                      <span className="text-xs text-slate-500 dark:text-slate-400 block">Valor Global Vigente:</span>
                      <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(selectedContract.valor_global)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 dark:text-slate-400 block">Repasse Mensal Médio:</span>
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                        {formatCurrency(selectedContract.valor_mensal)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Vigência & Timeline */}
                <div className="p-5 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-slate-800/60 dark:to-slate-800/30 border border-blue-200/70 dark:border-slate-700/80 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        Vigência Contratual
                      </h4>
                    </div>
                    <div className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                      {daysLeft !== null && daysLeft > 0 ? (
                        <span>Restam <strong>{daysLeft} dias</strong> de vigência</span>
                      ) : daysLeft !== null && daysLeft === 0 ? (
                        <span>Vigência encerra hoje</span>
                      ) : (
                        <span className="text-red-600">Vigência expirada</span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Data de Início</span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {formatDate(selectedContract.vigencia_inicio)}
                      </span>
                    </div>
                    <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Data de Término</span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {formatDate(selectedContract.vigencia_fim)}
                      </span>
                    </div>
                  </div>

                  {selectedContract.documento_referencia && (
                    <div className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                      <span className="font-semibold">Documento Base:</span> {selectedContract.documento_referencia}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: TERMO DE REFERÊNCIA (TR) */}
            {activeSubTab === 'termo_referencia' && (
              <div className="p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <ScrollText className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Termo de Referência (TR) da Contratação
                      </h3>
                      {tr && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          Vigente & Aprovado
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Documento técnico preliminar que estabelece as bases da contratação pública, diretrizes operacionais, obrigações e matriz de risco.
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      setTrForm(tr || {
                        numero_tr: `TR nº ${new Date().getFullYear()}`,
                        responsavel_elaboracao: 'Comissão Especial de Planejamento da SMS',
                        data_aprovacao: new Date().toISOString().split('T')[0],
                      });
                      setShowTrModal(true);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition shadow-xs shrink-0"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>{tr ? 'Editar Termo de Referência' : 'Cadastrar Termo de Referência'}</span>
                  </button>
                </div>

                {tr ? (
                  <div className="space-y-4">
                    {/* Header info card */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Número do TR</span>
                        <span className="text-sm font-bold text-indigo-700 dark:text-indigo-300 font-mono">
                          {tr.numero_tr}
                        </span>
                      </div>
                      <div className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Data de Aprovação</span>
                        <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                          {formatDate(tr.data_aprovacao)}
                        </span>
                      </div>
                      <div className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Elaboração Técnica</span>
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate block">
                          {tr.responsavel_elaboracao || 'SMS Ubatuba'}
                        </span>
                      </div>
                    </div>

                    {/* Content panels */}
                    <div className="space-y-3 text-xs">
                      <div className="p-4 bg-white dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                        <span className="font-bold text-slate-900 dark:text-white text-xs block">
                          1. Objeto Detalhado da Contratação
                        </span>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                          {tr.objeto_detalhado || 'Objeto não detalhado.'}
                        </p>
                      </div>

                      <div className="p-4 bg-white dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                        <span className="font-bold text-slate-900 dark:text-white text-xs block">
                          2. Justificativa e Interesse Público
                        </span>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                          {tr.justificativa_interesse_publico || 'Justificativa não informada.'}
                        </p>
                      </div>

                      <div className="p-4 bg-white dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                        <span className="font-bold text-slate-900 dark:text-white text-xs block">
                          3. Diretrizes Operacionais e Atendimento Humanizado
                        </span>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                          {tr.diretrizes_atendimento || 'Diretrizes não informadas.'}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="p-4 bg-white dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                          <span className="font-bold text-slate-900 dark:text-white text-xs block">
                            4. Critérios de Avaliação & SLAs
                          </span>
                          <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                            {tr.criterios_avaliacao || 'Critérios não informados.'}
                          </p>
                        </div>

                        <div className="p-4 bg-white dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                          <span className="font-bold text-slate-900 dark:text-white text-xs block">
                            5. Matriz de Riscos & Contingências
                          </span>
                          <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                            {tr.matriz_riscos || 'Matriz de riscos não cadastrada.'}
                          </p>
                        </div>
                      </div>

                      {tr.link_documento && (
                        <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 rounded-xl border border-indigo-200 dark:border-indigo-800 flex items-center justify-between">
                          <span className="font-semibold text-indigo-900 dark:text-indigo-300">
                            Documento Oficial Completo Publicado:
                          </span>
                          <a
                            href={tr.link_documento}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            <span>Acessar Diário Oficial</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-12 text-center bg-slate-50 dark:bg-slate-800/30 rounded-2xl border border-slate-200 dark:border-slate-800">
                    <ScrollText className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                      Nenhum Termo de Referência cadastrado para este contrato.
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1 mb-4">
                      O Termo de Referência documenta o planejamento da contratação, objeto, diretrizes e matriz de riscos.
                    </p>
                    <button
                      onClick={() => {
                        setTrForm({
                          numero_tr: `TR nº 14/2024 - SMS Ubatuba`,
                          responsavel_elaboracao: 'Comissão Especial de Planejamento da SMS',
                          data_aprovacao: new Date().toISOString().split('T')[0],
                        });
                        setShowTrModal(true);
                      }}
                      className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition shadow-xs"
                    >
                      Cadastrar Termo de Referência
                    </button>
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
                      <FileSignature className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Termos Aditivos Contratuais (Alterações Bilaterais)
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300">
                        {aditivos.length} Aditivo{aditivos.length !== 1 ? 's' : ''}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Instrumentos formais bilaterais para prorrogação de prazo, acréscimos/supressões de valor ou alterações qualitativas do objeto, com prévio parecer jurídico.
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      setAditivoForm({
                        numero: `${aditivos.length + 1}º Termo Aditivo`,
                        tipo: 'prorrogacao_vigencia',
                        data_assinatura: new Date().toISOString().split('T')[0],
                        vigencia_inicio: new Date().toISOString().split('T')[0],
                        valor_acrescimo: 0,
                        valor_supressao: 0,
                        novo_valor_global: selectedContract.valor_global,
                        novo_valor_mensal: selectedContract.valor_mensal,
                      });
                      setShowAditivoModal(true);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition shadow-xs shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Novo Termo Aditivo</span>
                  </button>
                </div>

                {aditivos.length > 0 ? (
                  <div className="space-y-3">
                    {aditivos.map((aditivo) => (
                      <div
                        key={aditivo.id}
                        className="p-5 rounded-2xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 hover:border-purple-300 dark:hover:border-purple-800 transition"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900 dark:text-white">
                              {aditivo.numero}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 uppercase">
                              {aditivo.tipo.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-slate-500">
                            <span>Assinado em: <strong>{formatDate(aditivo.data_assinatura)}</strong></span>
                            <button
                              onClick={() => handleDeleteAditivo(aditivo.id)}
                              className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded transition"
                              title="Excluir Aditivo"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                          {aditivo.vigencia_fim && (
                            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl">
                              <span className="text-[10px] text-slate-400 block font-bold uppercase">Nova Vigência Final</span>
                              <span className="font-bold text-blue-600 dark:text-blue-400 text-sm">
                                {formatDate(aditivo.vigencia_fim)}
                              </span>
                            </div>
                          )}

                          {aditivo.valor_acrescimo !== undefined && aditivo.valor_acrescimo > 0 && (
                            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl">
                              <span className="text-[10px] text-slate-400 block font-bold uppercase">Acréscimo de Valor</span>
                              <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                                + {formatCurrency(aditivo.valor_acrescimo)}
                              </span>
                            </div>
                          )}

                          {aditivo.novo_valor_global !== undefined && aditivo.novo_valor_global > 0 && (
                            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl">
                              <span className="text-[10px] text-slate-400 block font-bold uppercase">Novo Valor Global</span>
                              <span className="font-bold text-slate-900 dark:text-white text-sm">
                                {formatCurrency(aditivo.novo_valor_global)}
                              </span>
                            </div>
                          )}

                          {aditivo.novo_valor_mensal !== undefined && aditivo.novo_valor_mensal > 0 && (
                            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl">
                              <span className="text-[10px] text-slate-400 block font-bold uppercase">Novo Repasse Mensal</span>
                              <span className="font-bold text-slate-900 dark:text-white text-sm">
                                {formatCurrency(aditivo.novo_valor_mensal)}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50/70 dark:bg-slate-800/30 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                          <span className="font-bold block mb-0.5">Objeto / Justificativa da Alteração:</span>
                          <span>{aditivo.objeto_justificativa}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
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
                  <div className="p-10 text-center bg-slate-50 dark:bg-slate-800/30 rounded-2xl border border-slate-200 dark:border-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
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
                      <BookmarkCheck className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Termos de Apostilamento (Apostilas Unilaterais)
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        {apostilamentos.length} Apostilamento{apostilamentos.length !== 1 ? 's' : ''}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Instrumentos administrativos (Art. 136, Lei 14.133/2021) para anotações unilaterais sem alteração substancial: reajuste de preços por índice, repactuações ou dotação orçamentária.
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      setApostilamentoForm({
                        numero: `Apostilamento nº 0${apostilamentos.length + 1}/${new Date().getFullYear()}`,
                        tipo: 'reajuste_indice',
                        data_emissao: new Date().toISOString().split('T')[0],
                        indice_reajuste: 'IPCA/IBGE',
                        percentual_reajuste: 4.5,
                        impacto_financeiro_mensal: 0,
                      });
                      setShowApostilamentoModal(true);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition shadow-xs shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Novo Termo de Apostilamento</span>
                  </button>
                </div>

                {apostilamentos.length > 0 ? (
                  <div className="space-y-3">
                    {apostilamentos.map((ap) => (
                      <div
                        key={ap.id}
                        className="p-5 rounded-2xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 hover:border-amber-300 dark:hover:border-amber-800 transition"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900 dark:text-white">
                              {ap.numero}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 uppercase">
                              {ap.tipo.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-slate-500">
                            <span>Registrado em: <strong>{formatDate(ap.data_emissao)}</strong></span>
                            <button
                              onClick={() => handleDeleteApostilamento(ap.id)}
                              className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded transition"
                              title="Excluir Apostilamento"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                          {ap.indice_reajuste && (
                            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl">
                              <span className="text-[10px] text-slate-400 block font-bold uppercase">Índice / Parâmetro</span>
                              <span className="font-bold text-slate-900 dark:text-white">
                                {ap.indice_reajuste} {ap.percentual_reajuste ? `(${ap.percentual_reajuste}%)` : ''}
                              </span>
                            </div>
                          )}

                          {ap.impacto_financeiro_mensal !== undefined && ap.impacto_financeiro_mensal > 0 && (
                            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl">
                              <span className="text-[10px] text-slate-400 block font-bold uppercase">Impacto Mensal Adicionado</span>
                              <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                                + {formatCurrency(ap.impacto_financeiro_mensal)}
                              </span>
                            </div>
                          )}

                          {ap.responsavel_registro && (
                            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl">
                              <span className="text-[10px] text-slate-400 block font-bold uppercase">Setor / Responsável</span>
                              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">
                                {ap.responsavel_registro}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50/70 dark:bg-slate-800/30 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                          <span className="font-bold block mb-0.5">Descrição da Ocorrência Registrada:</span>
                          <span>{ap.descricao}</span>
                        </div>

                        {ap.dotacao_orcamentaria && (
                          <div className="text-[11px] text-slate-500 font-mono">
                            💼 {ap.dotacao_orcamentaria}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-10 text-center bg-slate-50 dark:bg-slate-800/30 rounded-2xl border border-slate-200 dark:border-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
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
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                    Lotes Operacionais e Áreas de Atuação
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {selectedContract.lots?.map((lot) => (
                      <div
                        key={lot.id}
                        className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800"
                      >
                        <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                          Lote {lot.numero}
                        </span>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white mt-1">
                          {lot.area}
                        </h4>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Diretrizes e Escopo do Plano de Trabalho
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Orientações técnicas, metodológicas e parâmetros de cumprimento das ações
                      </p>
                    </div>
                    {!editingPlanoText ? (
                      <button
                        onClick={() => setEditingPlanoText(true)}
                        className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg transition"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editar Diretrizes</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setEditingPlanoText(false)}
                          className="px-3 py-1 text-xs text-slate-500 hover:text-slate-700"
                        >
                          Cancelar
                        </button>
                        <button
                          onClick={handleSavePlanoText}
                          disabled={loading}
                          className="px-3 py-1 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition"
                        >
                          Salvar Diretrizes
                        </button>
                      </div>
                    )}
                  </div>

                  {editingPlanoText ? (
                    <textarea
                      rows={6}
                      value={planoTextDraft}
                      onChange={(e) => setPlanoTextDraft(e.target.value)}
                      placeholder="Descreva as atribuições, obrigações e diretrizes operacionais do plano de trabalho..."
                      className="w-full p-3.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none font-sans"
                    />
                  ) : (
                    <div className="p-4 bg-slate-50/80 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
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
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Metas Contratuais do Plano de Trabalho
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Atividades e quotas de referência por Cargo ou Equipe aplicadas automaticamente aos vínculos do contrato.
                    </p>
                  </div>
                  <button
                    onClick={() => {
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
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition shadow-xs shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Adicionar Meta ao Plano</span>
                  </button>
                </div>

                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="p-3 font-semibold">Código</th>
                        <th className="p-3 font-semibold">Descrição da Atividade</th>
                        <th className="p-3 font-semibold">Cargo / Equipe</th>
                        <th className="p-3 font-semibold">Natureza</th>
                        <th className="p-3 font-semibold">Periodicidade</th>
                        <th className="p-3 font-semibold text-right">Quota Referência</th>
                        <th className="p-3 font-semibold text-center">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                      {selectedContract.meta_itens && selectedContract.meta_itens.length > 0 ? (
                        selectedContract.meta_itens.map((meta) => (
                          <tr key={meta.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                            <td className="p-3 font-mono font-bold text-blue-600 dark:text-blue-400">
                              {meta.codigo_atividade}
                            </td>
                            <td className="p-3 font-medium">
                              {meta.descricao_atividade}
                            </td>
                            <td className="p-3 font-semibold text-slate-700 dark:text-slate-300">
                              {meta.cargo_nome ? (
                                <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                                  <Briefcase className="w-3 h-3 text-slate-400" />
                                  {meta.cargo_nome}
                                </span>
                              ) : meta.tipo_equipe ? (
                                <span className="inline-flex items-center gap-1 text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 px-2 py-0.5 rounded text-[11px] font-bold">
                                  <Users className="w-3 h-3" />
                                  Equipe {meta.tipo_equipe}
                                </span>
                              ) : (
                                'Geral'
                              )}
                            </td>
                            <td className="p-3 capitalize">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                meta.natureza === 'equipe'
                                  ? 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300'
                                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}>
                                {meta.natureza}
                              </span>
                            </td>
                            <td className="p-3 capitalize text-slate-500">
                              {meta.periodicidade}
                            </td>
                            <td className="p-3 font-bold text-right font-mono text-emerald-600 dark:text-emerald-400">
                              {meta.quantidade_referencia !== null ? meta.quantidade_referencia : 'Sem quota'}
                            </td>
                            <td className="p-3 text-center">
                              <button
                                onClick={() => handleDeleteMetaItem(meta.id)}
                                className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded transition"
                                title="Excluir meta do plano"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={7} className="p-6 text-center text-slate-400">
                            Nenhuma meta cadastrada neste plano de trabalho.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 7: MESES DE COMPETÊNCIA */}
            {activeSubTab === 'competencias' && (
              <div className="p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Meses de Competência de {selectedContract.titulo}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Crie meses para este contrato para gerenciar equipes, profissionais e registrar a produção semanal.
                    </p>
                  </div>
                  <button
                    onClick={() => setShowCompModal(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition shadow-xs shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Nova Competência para este Contrato</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {contractCompetencias.map((comp) => {
                    const isAberta = comp.estado === 'aberta';
                    const isEncerrada = comp.estado === 'encerrada';

                    return (
                      <div
                        key={comp.id}
                        className="p-5 rounded-2xl bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-blue-300 dark:hover:border-blue-700 transition flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-base font-extrabold text-slate-900 dark:text-white">
                              {comp.nome}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                isAberta
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300'
                                  : isEncerrada
                                  ? 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300 border border-slate-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300'
                              }`}
                            >
                              {comp.estado.replace('_', ' ')}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y border-slate-100 dark:border-slate-800 mb-3">
                            <div>
                              <span className="text-[10px] text-slate-400 block uppercase font-bold">
                                Profissionais
                              </span>
                              <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                                {comp.total_profissionais || 0}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block uppercase font-bold">
                                Vínculos Ativos
                              </span>
                              <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                                {comp.total_vinculos || 0}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2 pt-2">
                          <button
                            onClick={() => onSelectCompetencia(comp.id)}
                            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition shadow-xs"
                          >
                            <span>Abrir no Acompanhamento</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>

                          <div className="flex items-center justify-between gap-2 pt-1">
                            <button
                              onClick={() => {
                                setCopyTargetId(comp.id);
                                const otherComps = competencias.filter((c) => c.id !== comp.id);
                                if (otherComps.length > 0) setCopySourceId(otherComps[0].id);
                                setShowCopyModal(true);
                              }}
                              className="flex-1 flex items-center justify-center gap-1 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition border border-slate-200 dark:border-slate-700"
                              title="Copiar vínculos do mês anterior"
                            >
                              <Copy className="w-3 h-3 text-slate-500" />
                              <span>Copiar Vínculos</span>
                            </button>

                            <button
                              onClick={() => {
                                setStatusModalComp(comp);
                                setTargetStatus(isAberta ? 'encerrada' : 'aberta');
                              }}
                              className="flex-1 flex items-center justify-center gap-1 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition border border-slate-200 dark:border-slate-700"
                            >
                              {isAberta ? <Lock className="w-3 h-3 text-amber-500" /> : <Unlock className="w-3 h-3 text-emerald-500" />}
                              <span>{isAberta ? 'Encerrar' : isEncerrada ? 'Reabrir' : 'Abrir Mês'}</span>
                            </button>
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
          <div className="p-12 text-center text-slate-400">
            Nenhum contrato cadastrado.
          </div>
        )}
      </div>

      {/* MODAL 1: CONTRATO (CRIAR / EDITAR) */}
      {showContractModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600" />
                {contractForm.id ? 'Editar Contrato ou Convênio' : 'Cadastrar Novo Contrato / Convênio'}
              </h3>
              <button onClick={() => setShowContractModal(false)} className="text-slate-400 hover:text-slate-600 text-xs">
                Fechar
              </button>
            </div>

            <form onSubmit={handleSaveContract} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Tipo de Instrumento *</label>
                  <select
                    value={contractForm.tipo || 'contrato_gestao'}
                    onChange={(e) => setContractForm({ ...contractForm, tipo: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium"
                  >
                    <option value="contrato_gestao">Contrato de Gestão (OSS)</option>
                    <option value="convenio">Convênio Municipal / SUS</option>
                    <option value="termo_parceria">Termo de Parceria (OSCIP)</option>
                    <option value="contrato_servico">Contrato de Prestação de Serviços</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Status de Vigência *</label>
                  <select
                    value={contractForm.status_vigencia || 'vigente'}
                    onChange={(e) => setContractForm({ ...contractForm, status_vigencia: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium"
                  >
                    <option value="vigente">Vigente (Ativo)</option>
                    <option value="em_renovacao">Em Renovação / Termo Aditivo</option>
                    <option value="encerrado">Encerrado</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Número / Processo Administrativo *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Contrato 69/2025 - Processo Adm. 142/2025"
                  value={contractForm.numero_processo || ''}
                  onChange={(e) => setContractForm({ ...contractForm, numero_processo: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Título / Objeto do Contrato *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Gestão e Operacionalização da Atenção Básica e Especializada de Ubatuba"
                  value={contractForm.titulo || ''}
                  onChange={(e) => setContractForm({ ...contractForm, titulo: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Entidade Contratada / Parceira</label>
                  <input
                    type="text"
                    placeholder="Ex: Instituto de Saúde Pública / Organização Social"
                    value={contractForm.entidade || ''}
                    onChange={(e) => setContractForm({ ...contractForm, entidade: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">CNPJ da Contratada</label>
                  <input
                    type="text"
                    placeholder="00.000.000/0000-00"
                    value={contractForm.cnpj || ''}
                    onChange={(e) => setContractForm({ ...contractForm, cnpj: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Início da Vigência *</label>
                  <input
                    type="date"
                    required
                    value={contractForm.vigencia_inicio || ''}
                    onChange={(e) => setContractForm({ ...contractForm, vigencia_inicio: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Término da Vigência *</label>
                  <input
                    type="date"
                    required
                    value={contractForm.vigencia_fim || ''}
                    onChange={(e) => setContractForm({ ...contractForm, vigencia_fim: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Valor Global Vigente (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Ex: 28450000.00"
                    value={contractForm.valor_global || ''}
                    onChange={(e) => setContractForm({ ...contractForm, valor_global: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Repasse Mensal Médio (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Ex: 2370833.33"
                    value={contractForm.valor_mensal || ''}
                    onChange={(e) => setContractForm({ ...contractForm, valor_mensal: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Fiscal / Gestor Técnico do Contrato (SMS)</label>
                <input
                  type="text"
                  placeholder="Ex: Coordenação de Planejamento e Controle / SMS Ubatuba"
                  value={contractForm.gestor_responsavel || ''}
                  onChange={(e) => setContractForm({ ...contractForm, gestor_responsavel: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Documento Técnico de Referência</label>
                <input
                  type="text"
                  placeholder="Ex: Termo de Referência SMS Ubatuba - Anexo de Metas Quantitativas"
                  value={contractForm.documento_referencia || ''}
                  onChange={(e) => setContractForm({ ...contractForm, documento_referencia: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowContractModal(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs disabled:opacity-50"
                >
                  {loading ? 'Salvando...' : 'Salvar Contrato / Convênio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: TERMO DE REFERÊNCIA (TR) */}
      {showTrModal && selectedContract && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ScrollText className="w-5 h-5 text-indigo-600" />
                Cadastrar / Atualizar Termo de Referência (TR)
              </h3>
              <button onClick={() => setShowTrModal(false)} className="text-slate-400 hover:text-slate-600 text-xs">
                Fechar
              </button>
            </div>

            <form onSubmit={handleSaveTr} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Número de Identificação do TR *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: TR nº 14/2024 - SMS Ubatuba"
                    value={trForm.numero_tr || ''}
                    onChange={(e) => setTrForm({ ...trForm, numero_tr: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Data de Aprovação</label>
                  <input
                    type="date"
                    value={trForm.data_aprovacao || ''}
                    onChange={(e) => setTrForm({ ...trForm, data_aprovacao: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Comissão / Responsável Técnico pela Elaboração</label>
                <input
                  type="text"
                  placeholder="Ex: Comissão Especial de Gestão e Planejamento da SMS Ubatuba"
                  value={trForm.responsavel_elaboracao || ''}
                  onChange={(e) => setTrForm({ ...trForm, responsavel_elaboracao: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Objeto Detalhado da Contratação</label>
                <textarea
                  rows={3}
                  placeholder="Detalhamento técnico do objeto a ser executado no âmbito da rede municipal..."
                  value={trForm.objeto_detalhado || ''}
                  onChange={(e) => setTrForm({ ...trForm, objeto_detalhado: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Justificativa e Interesse Público</label>
                <textarea
                  rows={2}
                  placeholder="Motivação que justifica a realização do contrato de gestão ou convênio..."
                  value={trForm.justificativa_interesse_publico || ''}
                  onChange={(e) => setTrForm({ ...trForm, justificativa_interesse_publico: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Diretrizes Operacionais de Atendimento</label>
                <textarea
                  rows={2}
                  placeholder="Parâmetros de acolhimento humanizado, cobertura ESF, acompanhamento de ACS..."
                  value={trForm.diretrizes_atendimento || ''}
                  onChange={(e) => setTrForm({ ...trForm, diretrizes_atendimento: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Critérios de Avaliação & SLAs</label>
                  <textarea
                    rows={2}
                    placeholder="Ex: Cumprimento mínimo de 85% das metas físicas quadrimestrais..."
                    value={trForm.criterios_avaliacao || ''}
                    onChange={(e) => setTrForm({ ...trForm, criterios_avaliacao: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Matriz de Riscos & Contingências</label>
                  <textarea
                    rows={2}
                    placeholder="Riscos mapeados: absenteísmo, sazonalidade de alta temporada..."
                    value={trForm.matriz_riscos || ''}
                    onChange={(e) => setTrForm({ ...trForm, matriz_riscos: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Link do Documento Publicado (Diário Oficial)</label>
                <input
                  type="url"
                  placeholder="https://ubatuba.sp.gov.br/diario-oficial/..."
                  value={trForm.link_documento || ''}
                  onChange={(e) => setTrForm({ ...trForm, link_documento: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowTrModal(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs disabled:opacity-50"
                >
                  {loading ? 'Gravando...' : 'Salvar Termo de Referência'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: TERMO ADITIVO */}
      {showAditivoModal && selectedContract && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileSignature className="w-5 h-5 text-purple-600" />
                Registrar Novo Termo Aditivo
              </h3>
              <button onClick={() => setShowAditivoModal(false)} className="text-slate-400 hover:text-slate-600 text-xs">
                Fechar
              </button>
            </div>

            <form onSubmit={handleSaveAditivo} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Identificação do Aditivo *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: 1º Termo Aditivo"
                    value={aditivoForm.numero || ''}
                    onChange={(e) => setAditivoForm({ ...aditivoForm, numero: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-bold"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Tipo de Modificação Bilateral *</label>
                  <select
                    value={aditivoForm.tipo || 'prorrogacao_vigencia'}
                    onChange={(e) => setAditivoForm({ ...aditivoForm, tipo: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium"
                  >
                    <option value="prorrogacao_vigencia">Prorrogação de Prazo de Vigência</option>
                    <option value="acrescimo_valor">Acréscimo de Valor e Metas (+ até 25%)</option>
                    <option value="supressao_valor">Supressão de Valor e Metas (- até 25%)</option>
                    <option value="alteracao_qualitativa">Alteração Qualitativa do Objeto / Equipes</option>
                    <option value="reequilibrio">Reequilíbrio Econômico-Financeiro (Revisão)</option>
                    <option value="misto">Misto (Prorrogação + Ajuste Financeiro)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Data da Assinatura *</label>
                  <input
                    type="date"
                    required
                    value={aditivoForm.data_assinatura || ''}
                    onChange={(e) => setAditivoForm({ ...aditivoForm, data_assinatura: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Início da Vigência do Aditivo</label>
                  <input
                    type="date"
                    value={aditivoForm.vigencia_inicio || ''}
                    onChange={(e) => setAditivoForm({ ...aditivoForm, vigencia_inicio: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1 text-purple-700 dark:text-purple-300">
                    Nova Vigência Final do Contrato
                  </label>
                  <input
                    type="date"
                    value={aditivoForm.vigencia_fim || ''}
                    onChange={(e) => setAditivoForm({ ...aditivoForm, vigencia_fim: e.target.value })}
                    className="w-full px-3 py-2 bg-purple-50 dark:bg-purple-950/40 border border-purple-300 dark:border-purple-700 rounded-lg font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Acréscimo de Valor (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={aditivoForm.valor_acrescimo || ''}
                    onChange={(e) => setAditivoForm({ ...aditivoForm, valor_acrescimo: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Novo Valor Global do Contrato (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Ex: 29650000.00"
                    value={aditivoForm.novo_valor_global || ''}
                    onChange={(e) => setAditivoForm({ ...aditivoForm, novo_valor_global: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-bold text-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Novo Repasse Mensal (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Ex: 2470833.33"
                  value={aditivoForm.novo_valor_mensal || ''}
                  onChange={(e) => setAditivoForm({ ...aditivoForm, novo_valor_mensal: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Objeto e Justificativa Detalhada *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Descreva as alterações contratuais pactuadas e a fundamentação fático-jurídica..."
                  value={aditivoForm.objeto_justificativa || ''}
                  onChange={(e) => setAditivoForm({ ...aditivoForm, objeto_justificativa: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Parecer Jurídico Prévio</label>
                  <input
                    type="text"
                    placeholder="Ex: Parecer PG nº 341/2025"
                    value={aditivoForm.parecer_juridico || ''}
                    onChange={(e) => setAditivoForm({ ...aditivoForm, parecer_juridico: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Publicação no Diário Oficial</label>
                  <input
                    type="text"
                    placeholder="Ex: Edição 2045 de 18/06/2025"
                    value={aditivoForm.publicacao_diario || ''}
                    onChange={(e) => setAditivoForm({ ...aditivoForm, publicacao_diario: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAditivoModal(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-lg shadow-xs disabled:opacity-50"
                >
                  {loading ? 'Registrando...' : 'Confirmar e Registrar Aditivo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: TERMO DE APOSTILAMENTO */}
      {showApostilamentoModal && selectedContract && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BookmarkCheck className="w-5 h-5 text-amber-600" />
                Registrar Termo de Apostilamento (Apostila Unilateral)
              </h3>
              <button onClick={() => setShowApostilamentoModal(false)} className="text-slate-400 hover:text-slate-600 text-xs">
                Fechar
              </button>
            </div>

            <form onSubmit={handleSaveApostilamento} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Número do Apostilamento *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Apostilamento nº 01/2025"
                    value={apostilamentoForm.numero || ''}
                    onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, numero: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-bold font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Tipo de Apostilamento *</label>
                  <select
                    value={apostilamentoForm.tipo || 'reajuste_indice'}
                    onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, tipo: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium"
                  >
                    <option value="reajuste_indice">Reajuste de Preços por Índice Contratual (IPCA/INPC)</option>
                    <option value="repactuacao">Repactuação de Preços (Acordo/Convenção Coletiva)</option>
                    <option value="dotacao_orcamentaria">Atualização de Dotação Orçamentária / Empenho</option>
                    <option value="atualizacao_cadastral">Atualização Cadastral / Conta Bancária</option>
                    <option value="outro">Outro Registro Administrativo Unilateral</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Data da Emissão / Registro *</label>
                  <input
                    type="date"
                    required
                    value={apostilamentoForm.data_emissao || ''}
                    onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, data_emissao: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Índice Aplicado</label>
                  <input
                    type="text"
                    placeholder="Ex: IPCA Acumulado 12m"
                    value={apostilamentoForm.indice_reajuste || ''}
                    onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, indice_reajuste: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Percentual (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Ex: 4.51"
                    value={apostilamentoForm.percentual_reajuste || ''}
                    onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, percentual_reajuste: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Impacto Financeiro no Repasse Mensal (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Ex: 106924.58"
                    value={apostilamentoForm.impacto_financeiro_mensal || ''}
                    onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, impacto_financeiro_mensal: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-bold text-emerald-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Responsável / Setor Registrador</label>
                  <input
                    type="text"
                    placeholder="Ex: Departamento de Finanças / Fundo Municipal de Saúde"
                    value={apostilamentoForm.responsavel_registro || ''}
                    onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, responsavel_registro: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Descrição e Justificativa Administrativa *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Descreva a ocorrência registrada na apostila, cláusula contratual de previsão..."
                  value={apostilamentoForm.descricao || ''}
                  onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, descricao: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Dotação Orçamentária / Nota de Empenho</label>
                <input
                  type="text"
                  placeholder="Ex: Dotação 10.301.0012.2045 - Fonte 01.300.0000 - Empenho 2025NE00341"
                  value={apostilamentoForm.dotacao_orcamentaria || ''}
                  onChange={(e) => setApostilamentoForm({ ...apostilamentoForm, dotacao_orcamentaria: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowApostilamentoModal(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs disabled:opacity-50"
                >
                  {loading ? 'Registrando...' : 'Registrar Apostilamento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: ADICIONAR META AO PLANO */}
      {showMetaModal && selectedContract && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Target className="w-4 h-4 text-purple-600" />
                Adicionar Meta Contratual ao Plano de Trabalho
              </h3>
              <button onClick={() => setShowMetaModal(false)} className="text-slate-400 hover:text-slate-600 text-xs">
                Fechar
              </button>
            </div>

            <form onSubmit={handleSaveMetaItem} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Natureza da Meta *</label>
                  <select
                    value={metaForm.natureza}
                    onChange={(e) => setMetaForm({ ...metaForm, natureza: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium"
                  >
                    <option value="individual">Individual (Por Profissional)</option>
                    <option value="equipe">Equipe (Meta Coletiva, ex: eMulti)</option>
                  </select>
                </div>

                {metaForm.natureza === 'individual' ? (
                  <div>
                    <label className="block font-semibold mb-1">Cargo Vinculado *</label>
                    <select
                      value={metaForm.cargo_id || ''}
                      onChange={(e) => setMetaForm({ ...metaForm, cargo_id: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium"
                    >
                      {cargos.map((cg) => (
                        <option key={cg.id} value={cg.id}>{cg.nome}</option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold mb-1">Tipo de Equipe *</label>
                    <input
                      type="text"
                      placeholder="Ex: eMulti, ESF, EMAD"
                      value={metaForm.tipo_equipe || ''}
                      onChange={(e) => setMetaForm({ ...metaForm, tipo_equipe: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Código da Atividade *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: MED-01"
                    value={metaForm.codigo_atividade}
                    onChange={(e) => setMetaForm({ ...metaForm, codigo_atividade: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Periodicidade *</label>
                  <select
                    value={metaForm.periodicidade}
                    onChange={(e) => setMetaForm({ ...metaForm, periodicidade: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium"
                  >
                    <option value="semanal">Semanal (S1 a S4)</option>
                    <option value="mensal">Mensal</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Quota Referência</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Ex: 80"
                    value={metaForm.quantidade_referencia}
                    onChange={(e) => setMetaForm({ ...metaForm, quantidade_referencia: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Descrição Detalhada da Atividade *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Consultas médicas agendadas e demanda espontânea na Atenção Básica"
                  value={metaForm.descricao_atividade}
                  onChange={(e) => setMetaForm({ ...metaForm, descricao_atividade: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowMetaModal(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs disabled:opacity-50"
                >
                  {loading ? 'Adicionando...' : 'Adicionar Meta ao Contrato'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: CRIAR NOVA COMPETÊNCIA */}
      {showCompModal && selectedContract && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600" />
                Criar Mês de Competência
              </h3>
              <button onClick={() => setShowCompModal(false)} className="text-slate-400 hover:text-slate-600 text-xs">
                Fechar
              </button>
            </div>

            <form onSubmit={handleCreateCompetencia} className="space-y-3.5 text-xs">
              <div className="p-3 bg-blue-50/70 dark:bg-blue-950/40 rounded-xl border border-blue-200 dark:border-blue-800">
                <span className="text-[11px] text-blue-900 dark:text-blue-300 block">
                  Contrato Vinculado: <strong>{selectedContract.titulo}</strong> ({selectedContract.numero_processo})
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Mês *</label>
                  <select
                    value={newMes}
                    onChange={(e) => setNewMes(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium"
                  >
                    {mesesNomes.map((nome, idx) => (
                      <option key={idx + 1} value={idx + 1}>
                        {nome} ({idx + 1})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Ano *</label>
                  <input
                    type="number"
                    min="2025"
                    max="2035"
                    value={newAno}
                    onChange={(e) => setNewAno(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-bold"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCompModal(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs disabled:opacity-50"
                >
                  {loading ? 'Criando...' : 'Confirmar e Criar Mês'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 7: COPIAR CONFIGURAÇÃO */}
      {showCopyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Copy className="w-4 h-4 text-blue-600" />
                Copiar Configuração de Vínculos
              </h3>
              <button onClick={() => setShowCopyModal(false)} className="text-slate-400 hover:text-slate-600 text-xs">
                Fechar
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold mb-1">Mês de Origem (Copiar de quem):</label>
                <select
                  value={copySourceId}
                  onChange={(e) => setCopySourceId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-bold"
                >
                  {competencias
                    .filter((c) => c.id !== copyTargetId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome} ({c.estado}) • {c.total_profissionais || 0} profissionais
                      </option>
                    ))}
                </select>
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-300 space-y-1">
                <span className="font-bold block">Garantia Regulatória de Integridade:</span>
                <span>
                  A cópia replica os vínculos, unidades, equipes, cargos, carga horária e metas de referência. <strong>Nenhum dado de produção ou saldo do mês anterior é copiado</strong>. O mês de destino inicia com saldo limpo.
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCopyModal(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleCopyConfig}
                  disabled={loading}
                  className="px-4 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs disabled:opacity-50"
                >
                  {loading ? 'Replicando...' : 'Replicar Vínculos'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 8: STATUS DA COMPETÊNCIA */}
      {statusModalComp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600" />
              Alterar Estado de {statusModalComp.nome}
            </h3>

            <form onSubmit={handleStatusChange} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold mb-1">Novo Estado:</label>
                <select
                  value={targetStatus}
                  onChange={(e) => setTargetStatus(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-bold"
                >
                  <option value="em_preparacao">Em preparação (Ajustes de vínculos)</option>
                  <option value="aberta">Aberta (Alimentação e acompanhamento ativo)</option>
                  <option value="encerrada">Encerrada (Somente consulta e auditoria)</option>
                </select>
              </div>

              {statusModalComp.estado === 'encerrada' && targetStatus !== 'encerrada' && (
                <div>
                  <label className="block font-semibold mb-1 text-amber-700 dark:text-amber-400">
                    Justificativa Obrigatória para Reabertura:
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={reopenJustificativa}
                    onChange={(e) => setReopenJustificativa(e.target.value)}
                    placeholder="Descreva o motivo formal da reabertura desta competência encerrada..."
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-amber-300 dark:border-amber-700 rounded-lg"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setStatusModalComp(null)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs disabled:opacity-50"
                >
                  {loading ? 'Salvando...' : 'Confirmar Estado'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import {
  X,
  Users,
  UserPlus,
  KeyRound,
  ShieldCheck,
  Check,
  Trash2,
  Edit2,
  Lock,
  Eye,
  EyeOff,
  Search,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { User } from '../types';
import { api } from '../services/api';

interface OperadoresModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
  users: User[];
  onSelectUser: (user: User) => void;
  onRefreshUsers: () => Promise<void>;
}

export const OperadoresModal: React.FC<OperadoresModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  users,
  onSelectUser,
  onRefreshUsers,
}) => {
  const [activeTab, setActiveTab] = useState<'lista' | 'novo' | 'login'>('lista');
  const [search, setSearch] = useState('');
  const [editingOperator, setEditingOperator] = useState<User | null>(null);

  // Form state
  const [formNome, setFormNome] = useState('');
  const [formCargo, setFormCargo] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formSenha, setFormSenha] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Quick login state
  const [loginIdent, setLoginIdent] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  if (!isOpen) return null;

  const resetForm = () => {
    setEditingOperator(null);
    setFormNome('');
    setFormCargo('');
    setFormEmail('');
    setFormSenha('');
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleOpenEdit = (user: User) => {
    setEditingOperator(user);
    setFormNome(user.nome);
    setFormCargo(user.cargo || 'Operador do Sistema');
    setFormEmail(user.email);
    setFormSenha(''); // leave empty unless changing
    setErrorMsg(null);
    setSuccessMsg(null);
    setActiveTab('novo');
  };

  const handleSaveOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formNome.trim() || !formCargo.trim() || !formEmail.trim()) {
      setErrorMsg('Preencha todos os campos obrigatórios (Nome, Cargo e Login).');
      return;
    }

    try {
      setLoading(true);
      setErrorMsg(null);
      await api.createOrUpdateOperador(
        {
          id: editingOperator?.id,
          nome: formNome.trim(),
          cargo: formCargo.trim(),
          email: formEmail.trim(),
          senha: formSenha.trim() || undefined,
        },
        currentUser ? { id: currentUser.id, nome: currentUser.nome } : undefined
      );

      setSuccessMsg(editingOperator ? 'Operador atualizado com sucesso!' : 'Novo operador cadastrado com sucesso!');
      await onRefreshUsers();
      setTimeout(() => {
        resetForm();
        setActiveTab('lista');
      }, 1200);
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao salvar operador.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteOperator = async (id: string, nome: string) => {
    if (users.length <= 1) {
      alert('O sistema deve possuir pelo menos um operador.');
      return;
    }
    if (!confirm(`Deseja realmente remover o operador ${nome}?`)) return;

    try {
      setLoading(true);
      await api.deleteOperador(id, currentUser ? { id: currentUser.id, nome: currentUser.nome } : undefined);
      await onRefreshUsers();
      if (currentUser?.id === id) {
        // Switch to first remaining operator
        const remaining = users.filter((u) => u.id !== id);
        if (remaining.length > 0) onSelectUser(remaining[0]);
      }
    } catch (err: any) {
      alert(err.message || 'Erro ao remover operador.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginIdent.trim() || !loginPassword.trim()) {
      setLoginError('Informe o login e a senha.');
      return;
    }

    try {
      setLoading(true);
      setLoginError(null);
      const user = await api.login(loginIdent.trim(), loginPassword.trim());
      onSelectUser(user);
      onClose();
    } catch (err: any) {
      setLoginError(err.message || 'Credenciais inválidas.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickSwitch = (user: User) => {
    setLoginIdent(user.email);
    setLoginPassword('');
    setLoginError(null);
    setActiveTab('login');
  };

  const filteredUsers = users.filter(
    (u) =>
      u.nome.toLowerCase().includes(search.toLowerCase()) ||
      (u.cargo && u.cargo.toLowerCase().includes(search.toLowerCase())) ||
      u.email.toLowerCase().includes(search.toLowerCase())
  );

  const cargoSuggestions = [
    'Médico da ESF',
    'Médica Especialista',
    'Enfermeiro de Família',
    'Enfermeira de Família',
    'Cirurgião Dentista',
    'Agente Comunitário de Saúde',
    'Fisioterapeuta eMulti',
    'Gerente de Unidade Básica',
    'Coordenador Geral',
    'Gestor do Contrato',
    'Auditor Interno de Saúde',
    'Assistente Administrativo',
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl overflow-hidden my-8">
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Operadores do Sistema</span>
                <span className="text-[11px] font-semibold bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200 px-2.5 py-0.5 rounded-full">
                  Perfil Único: Operador
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Cada operador possui seu próprio login e senha, podendo compartilhar o mesmo cargo.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="flex border-b border-slate-100 dark:border-slate-800 px-6 pt-3 bg-white dark:bg-slate-900 gap-4">
          <button
            onClick={() => {
              resetForm();
              setActiveTab('lista');
            }}
            className={`pb-3 text-xs sm:text-sm font-semibold transition border-b-2 flex items-center gap-2 ${
              activeTab === 'lista'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Lista de Operadores ({users.length})</span>
          </button>

          <button
            onClick={() => {
              resetForm();
              setActiveTab('novo');
            }}
            className={`pb-3 text-xs sm:text-sm font-semibold transition border-b-2 flex items-center gap-2 ${
              activeTab === 'novo'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>{editingOperator ? 'Editar Operador' : 'Novo Operador'}</span>
          </button>

          <button
            onClick={() => {
              setLoginError(null);
              setActiveTab('login');
            }}
            className={`pb-3 text-xs sm:text-sm font-semibold transition border-b-2 flex items-center gap-2 ${
              activeTab === 'login'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Entrar com Senha</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 max-h-[65vh] overflow-y-auto">
          {/* TAB 1: LIST */}
          {activeTab === 'lista' && (
            <div className="space-y-4">
              {/* Search */}
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar por nome, cargo ou login..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
                />
              </div>

              {/* Operators list */}
              <div className="space-y-2.5">
                {filteredUsers.map((u) => {
                  const isCurrent = currentUser?.id === u.id;
                  return (
                    <div
                      key={u.id}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-2xl border transition gap-3 ${
                        isCurrent
                          ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-300 dark:border-blue-700'
                          : 'bg-white dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700/60 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${
                            isCurrent
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {u.nome.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 truncate">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {u.nome}
                            </h4>
                            {isCurrent && (
                              <span className="text-[10px] font-bold uppercase tracking-wider bg-blue-600 text-white px-2 py-0.5 rounded-full shrink-0">
                                Ativo na Sessão
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            <span className="font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-700/70 px-2 py-0.5 rounded-md">
                              {u.cargo || 'Operador'}
                            </span>
                            <span>•</span>
                            <span className="font-mono text-[11px]">login: <strong>{u.email}</strong></span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                        {!isCurrent && (
                          <button
                            onClick={() => handleQuickSwitch(u)}
                            className="px-2.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-lg transition flex items-center gap-1"
                            title="Entrar com a senha deste operador"
                          >
                            <span>Entrar</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleOpenEdit(u)}
                          className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition"
                          title="Editar cargo e dados do operador"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {users.length > 1 && (
                          <button
                            onClick={() => handleDeleteOperator(u.id, u.nome)}
                            className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition"
                            title="Remover operador"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: CREATE / EDIT */}
          {activeTab === 'novo' && (
            <form onSubmit={handleSaveOperator} className="space-y-4">
              {errorMsg && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs rounded-xl font-medium">
                  {errorMsg}
                </div>
              )}
              {successMsg && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs rounded-xl font-medium flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  <span>{successMsg}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nome Completo do Operador *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Dra. Mariana Vasconcellos, Dr. Carlos Meirelles"
                  value={formNome}
                  onChange={(e) => setFormNome(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Cargo Institucional *
                  </label>
                  <span className="text-[10px] text-slate-400">
                    Múltiplos operadores podem ter o mesmo cargo
                  </span>
                </div>
                <input
                  type="text"
                  required
                  list="cargos-sugestoes"
                  placeholder="Ex: Médico da ESF, Enfermeiro, Agente Comunitário de Saúde, Coordenador"
                  value={formCargo}
                  onChange={(e) => setFormCargo(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
                />
                <datalist id="cargos-sugestoes">
                  {cargoSuggestions.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {cargoSuggestions.slice(0, 5).map((sug) => (
                    <button
                      type="button"
                      key={sug}
                      onClick={() => setFormCargo(sug)}
                      className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Login / Usuário de Acesso *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: mariana.vasconcellos ou email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {editingOperator ? 'Nova Senha (deixe em branco para manter)' : 'Senha Própria *'}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder={editingOperator ? 'Manter senha atual' : 'Senha do operador'}
                      value={formSenha}
                      onChange={(e) => setFormSenha(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setActiveTab('lista');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-md shadow-blue-500/20 disabled:opacity-60 transition"
                >
                  {loading ? 'Salvando...' : editingOperator ? 'Salvar Alterações' : 'Cadastrar Operador'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: LOGIN WITH PASSWORD */}
          {activeTab === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4 max-w-md mx-auto py-2">
              <div className="text-center space-y-1 mb-4">
                <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 rounded-2xl flex items-center justify-center mx-auto mb-2">
                  <Lock className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Autenticação de Operador
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Entre com suas credenciais próprias para que suas ações fiquem devidamente registradas na trilha de auditoria.
                </p>
              </div>

              {loginError && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs rounded-xl font-medium">
                  {loginError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Login / Usuário
                </label>
                <input
                  type="text"
                  required
                  placeholder="Seu login (ex: admin, carlos.meirelles, fernanda.lins)"
                  value={loginIdent}
                  onChange={(e) => setLoginIdent(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white font-mono"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Senha
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="Sua senha individual"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Dica de demonstração inicial: senha padrão é <strong>123</strong> (ou <strong>admin</strong> para o coordenador).
                </p>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 disabled:opacity-60 transition"
                >
                  {loading ? 'Verificando...' : 'Entrar como Operador'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { auth } from '../services/api';
import { Button, Modal } from '../ui';

/** Troca a senha por uma temporária; a definitiva é escolhida no próximo acesso. */
export function GerarSenhaModal({ onClose }: { onClose: () => void }) {
  const { logout } = useAuth();
  const [senha, setSenha] = useState('');
  const [copiada, setCopiada] = useState(false);
  const [guardei, setGuardei] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');

  const gerar = async () => {
    setOcupado(true); setErro('');
    try { setSenha((await auth.gerarSenha()).senha_temporaria); }
    catch (e: any) { setErro(e.message); }
    finally { setOcupado(false); }
  };
  const copiar = async () => {
    try { await navigator.clipboard.writeText(senha); setCopiada(true); setGuardei(true); }
    catch { setErro('Não foi possível copiar automaticamente. Selecione a senha e copie.'); }
  };

  return senha ? (
    // Sem fechar por fora: a senha não aparece de novo.
    <Modal title="Sua senha temporária" size="sm" dismissible={false} onClose={() => {}}
      footer={<Button disabled={!guardei} onClick={() => logout()}>Sair e entrar com ela</Button>}>
      <p className="text-body text-ink-muted">Ela aparece somente agora. No próximo acesso, informe esta senha e escolha a nova.</p>
      <div className="flex flex-wrap items-center gap-2 my-3">
        <code className="flex-1 text-title bg-surface-sunken rounded-md px-4 py-3 select-all tracking-wider break-all">{senha}</code>
        <Button variant="secondary" onClick={copiar}>{copiada ? 'Copiada' : 'Copiar'}</Button>
      </div>
      <label className="ma-imp-check"><input type="checkbox" checked={guardei} onChange={(e) => setGuardei(e.target.checked)} /> Já copiei a senha</label>
      {erro ? <p role="alert" className="text-body text-danger">{erro}</p> : null}
    </Modal>
  ) : (
    <Modal title="Alterar senha" size="sm" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button disabled={ocupado} onClick={gerar}>{ocupado ? 'Gerando…' : 'Confirmar'}</Button></>}>
      <p className="text-body text-ink-muted">Sua senha será alterada por uma temporária. Depois você poderá definir a nova no próximo login. Seus outros acessos serão encerrados.</p>
      {erro ? <p role="alert" className="text-body text-danger">{erro}</p> : null}
    </Modal>
  );
}

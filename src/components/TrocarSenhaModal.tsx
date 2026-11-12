import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { Button, Input, Modal } from '../ui';

interface Props {
  /** Troca obrigatória (primeiro acesso ou senha redefinida): não pode ser fechada. */
  obrigatoria?: boolean;
  onClose?: () => void;
}

export function TrocarSenhaModal({ obrigatoria = false, onClose }: Props) {
  const { trocarSenha, logout } = useAuth();
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [confirma, setConfirma] = useState('');
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const erroConfirma = confirma && nova !== confirma ? 'As senhas não conferem.' : undefined;
  const invalido = !atual || nova.length < 8 || nova !== confirma;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (invalido || enviando) return;
    setErro('');
    setEnviando(true);
    try {
      await trocarSenha(atual, nova);
      setOk(true);
      if (!obrigatoria) setTimeout(() => onClose?.(), 1200);
    } catch (err: any) {
      setErro(err?.message || 'Não foi possível alterar a senha.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal
      title={obrigatoria ? 'Defina uma nova senha' : 'Alterar senha'}
      subtitle={obrigatoria ? 'Por segurança, troque a senha temporária antes de continuar.' : 'Suas outras sessões serão encerradas.'}
      onClose={() => onClose?.()}
      dismissible={!obrigatoria}
      size="sm"
      footer={
        <>
          {obrigatoria ? <Button variant="ghost" onClick={() => logout()}>Sair</Button> : <Button variant="secondary" onClick={() => onClose?.()}>Cancelar</Button>}
          <Button type="submit" form="form-trocar-senha" disabled={invalido || enviando || ok}>{enviando ? 'Salvando…' : 'Salvar senha'}</Button>
        </>
      }
    >
      <form id="form-trocar-senha" onSubmit={enviar} className="flex flex-col gap-4" noValidate>
        <Input label="Senha atual" type="password" autoComplete="current-password" value={atual} onChange={(e) => setAtual(e.target.value)} autoFocus />
        <Input label="Nova senha" type="password" autoComplete="new-password" value={nova} onChange={(e) => setNova(e.target.value)}
          hint="Mínimo de 8 caracteres." />
        <Input label="Confirmar nova senha" type="password" autoComplete="new-password" value={confirma}
          onChange={(e) => setConfirma(e.target.value)} error={erroConfirma} />
        {erro ? <p role="alert" className="text-body text-danger">{erro}</p> : null}
        {ok ? <p role="status" className="text-body text-success">Senha alterada com sucesso.</p> : null}
      </form>
    </Modal>
  );
}

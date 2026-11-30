import { useState } from 'react';
import { Card, Tabs } from '../../ui';
import { UsuariosView } from './UsuariosView';
import { SessoesView } from './SessoesView';
import { DadosView } from './DadosView';
import { AuditoriaView } from '../AuditoriaView';

const ABAS = [
  { id: 'usuarios', label: 'Usuários' },
  { id: 'sessoes', label: 'Acessos ativos' },
  { id: 'dados', label: 'Dados do banco' },
  { id: 'auditoria', label: 'Histórico de alterações' },
];

/** Área restrita ao Operador (o servidor também bloqueia: /api/admin exige admin.usuarios). */
export function AdminView() {
  const [aba, setAba] = useState('usuarios');
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-heading-1 text-ink">Administração</h1>
        <p className="text-body-lg text-ink-muted">Usuários, acessos em andamento e histórico de alterações do sistema.</p>
      </div>
      <Tabs items={ABAS} value={aba} onChange={setAba} />
      <Card>
        {aba === 'usuarios' && <UsuariosView />}
        {aba === 'sessoes' && <SessoesView />}
        {aba === 'dados' && <DadosView />}
        {aba === 'auditoria' && <AuditoriaView />}
      </Card>
    </div>
  );
}

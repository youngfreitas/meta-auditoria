import { useState } from 'react';
import { Card, Tabs } from '../../ui';
import { UsuariosView } from './UsuariosView';
import { SessoesView } from './SessoesView';
import { AuditoriaView } from '../AuditoriaView';

const ABAS = [
  { id: 'usuarios', label: 'Usuários' },
  { id: 'sessoes', label: 'Sessões' },
  { id: 'auditoria', label: 'Auditoria e logs' },
];

/** Área restrita ao perfil dev (o servidor também bloqueia: /api/admin exige dev). */
export function AdminView() {
  const [aba, setAba] = useState('usuarios');
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-heading-1 text-ink">Administração</h1>
        <p className="text-body-lg text-ink-muted">Usuários, sessões ativas e trilha de auditoria.</p>
      </div>
      <Tabs items={ABAS} value={aba} onChange={setAba} />
      <Card>
        {aba === 'usuarios' && <UsuariosView />}
        {aba === 'sessoes' && <SessoesView />}
        {aba === 'auditoria' && <AuditoriaView />}
      </Card>
    </div>
  );
}

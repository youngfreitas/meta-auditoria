import { useState } from 'react';
import { Card, Tabs } from '../../ui';
import { ResumoView } from './ResumoView';
import { UsuariosView } from './UsuariosView';
import { SessoesView } from './SessoesView';
import { DadosView } from './DadosView';
import { PerfisView } from './PerfisView';
import { AuditoriaView } from '../AuditoriaView';

const ABAS = [
  { id: 'resumo', label: 'Visão geral' },
  { id: 'usuarios', label: 'Usuários' },
  { id: 'sessoes', label: 'Acessos ativos' },
  { id: 'perfis', label: 'Perfis e permissões' },
  { id: 'dados', label: 'Dados e backup' },
  { id: 'auditoria', label: 'Histórico de alterações' },
];

/** Área restrita ao Operador (o servidor também bloqueia: /api/admin exige admin.usuarios). */
export function AdminView() {
  const [aba, setAba] = useState('resumo');
  return (
    <div className="flex flex-col gap-6">
      <Tabs items={ABAS} value={aba} onChange={setAba} />
      {aba === 'resumo' ? <ResumoView onAbrir={setAba} /> : (
        <Card>
          {aba === 'usuarios' && <UsuariosView />}
          {aba === 'sessoes' && <SessoesView />}
          {aba === 'perfis' && <PerfisView />}
          {aba === 'dados' && <DadosView />}
          {aba === 'auditoria' && <AuditoriaView />}
        </Card>
      )}
    </div>
  );
}

<div align="center">

<img src="public/brand/horizontal-cor.svg" alt="Meta Auditoria" height="72" />

# Meta Auditoria

**Gestão de metas e produção da rede municipal de saúde de Ubatuba**

Acompanhe, semana a semana, o que cada profissional produziu frente à meta do contrato, com redistribuição automática de saldos e trilha de auditoria completa.

[![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![SQLite](https://img.shields.io/badge/SQLite-WAL-003B57?logo=sqlite&logoColor=white)](https://sqlite.org)
[![Docker](https://img.shields.io/badge/Docker-pronto-2496ED?logo=docker&logoColor=white)](Dockerfile)
[![Deploy](https://img.shields.io/badge/deploy-Coolify-6D28D9)](https://coolify.io)
[![Testes](https://img.shields.io/badge/testes-134%20passando-16A34A)](#-testes)
[![Backup](https://img.shields.io/badge/backup-di%C3%A1rio%20no%20Drive-1A73E8?logo=googledrive&logoColor=white)](docs/BACKUP-DRIVE.md)

<sub>Secretaria Municipal de Saúde de Ubatuba · Contrato nº 69/2025 · Santa Casa de Misericórdia Irmandade Senhor dos Passos de Ubatuba</sub>

</div>

---

## Telas

> Os prints usam **nomes fictícios**. Os dados reais de profissionais não aparecem neste repositório.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/visao-geral.png" alt="Visão geral" /><br /><sub><b>Visão geral</b> · quem cumpriu, quem não cumpriu e quanto falta, por unidade</sub></td>
    <td width="50%"><img src="docs/screenshots/acompanhamento.png" alt="Acompanhamento" /><br /><sub><b>Acompanhamento</b> · meta e produção por semana, com saldo redistribuído</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/inconsistencias.png" alt="Inconsistências e alertas" /><br /><sub><b>Inconsistências e alertas</b> · pendências por severidade, com ação recomendada</sub></td>
    <td width="50%"><img src="docs/screenshots/contratos.png" alt="Contratos e convênios" /><br /><sub><b>Contratos e convênios</b> · aditivos, apostilamentos e plano de trabalho</sub></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/login.png" alt="Login" width="70%" /><br /><sub><b>Acesso</b> · login por usuário e senha, com perfis de permissão</sub></td>
  </tr>
</table>

## Principais recursos

- **Fluxo contrato → lote → competência**, com unidades, equipes, cargos e profissionais.
- **Semanas editáveis por competência** (N semanas, com calendário real e anos bissextos).
- **Redistribuição automática do saldo** da meta pelas semanas restantes.
- **Metas por cargo, carga horária e serviço do plano**, com versões do plano (contrato original e 1º aditivo).
- **Importação** de produção em XLSX/CSV, com prévia, revisão por meta e proteção contra duplicidade.
- **Exportação** oficial em XLSX e relatórios filtrados em PDF ou CSV.
- **Inconsistências e alertas** com severidade e ação recomendada.
- **Auditoria completa** de alterações, com justificativa obrigatória para reabrir competências.
- **Perfis de acesso** (Operador, Auditor e Acompanhamento) aplicados no servidor.
- **Tema claro e escuro**, com layout responsivo.

## Regras de negócio

### Redistribuição semanal de saldos

Implementada de forma pura em [`src/domain/redistribution.ts`](src/domain/redistribution.ts):

```text
saldoProjetado = metaMensal

para i de 1 até N:                       # N = semanas da competência
    periodosRestantes = N - i + 1
    metaProjetada[i] = teto(max(saldoProjetado, 0) / periodosRestantes)

    se producao[i] foi informada (inclusive zero):
        saldoProjetado -= producao[i]
    senão:
        saldoProjetado -= metaProjetada[i]
```

- **Produção mensal:** soma só das produções efetivamente informadas.
- **Falta cumprir:** `max(metaMensal - producaoMensal, 0)`. O **excedente** aparece explicitamente.
- **Semana vazia** é "não informada", nunca produção zero.
- Produção acima da meta não compensa a falta em outra meta.

### Competências

- Estados: `em_preparacao`, `aberta` e `encerrada`.
- A **cópia de configuração** leva cadastros, lotações e metas, mas **nunca a produção lançada** nem saldos pendentes.
- Reabrir uma competência encerrada é exclusivo do Operador e exige justificativa, registrada na auditoria.
- A população vinculada dos ACS é por mês e lotação; **vazio significa não informado**, não zero.

### Contrato e plano de trabalho

- O sistema nasce com os dados reais do Contrato nº 69/2025 (Processo 10429/2025), em duas versões de metas: **contrato original** e **1º aditivo**, que vale a partir de **julho/2026** (`src/domain/planoTrabalho.ts`).
- O vínculo recebe só as metas do seu cargo, da sua carga horária e do serviço do plano da unidade.
- Metas que deixam de valer são **arquivadas, nunca apagadas**.
- O CNES da unidade é obrigatório (7 dígitos) e único entre unidades ativas.

### Perfis de acesso

| Ação | Operador | Auditor | Acompanhamento |
|---|:-:|:-:|:-:|
| Consultar tudo e exportar | ✔ | ✔ | ✔ |
| Lançar produção e população dos ACS | ✔ | ✔ | ✔ |
| Importar arquivo de produção | ✔ | ✔ | ✘ |
| Cadastro da rede (unidades, equipes, cargos, profissionais) | ✔ | ✔ | ✘ |
| Criar, abrir e encerrar competências; ajustar metas | ✔ | ✔ | ✘ |
| Reabrir competência encerrada | ✔ | ✘ | ✘ |
| Contratos, aditivos e plano de trabalho | ✔ | ✘ | ✘ |
| Administração (usuários, sessões, auditoria) | ✔ | ✘ | ✘ |

A matriz está em [`src/domain/permissoes.ts`](src/domain/permissoes.ts) e é aplicada no servidor; mutação sem regra é negada.

## Stack

| Camada | Tecnologias |
|---|---|
| Frontend | React 19, Vite 8, Tailwind CSS 4, lucide-react |
| Backend | Node.js 24, Express, tsx |
| Banco | SQLite (better-sqlite3, modo WAL) |
| Relatórios | pdfkit (PDF), xlsx (planilhas) |
| Segurança | bcryptjs, sessão em cookie `httpOnly` com token gravado como hash, bloqueio após 5 falhas |
| Entrega | Docker, Coolify |

## Como rodar

### Desenvolvimento

```bash
npm install
npm run dev        # http://localhost:3000
```

Na primeira execução o banco `data/producao_saude.db` é criado com o contrato e o plano de trabalho. O usuário **Operador** é criado a partir de variáveis de ambiente (veja `.env.example`). Sem `OPERADOR_PASSWORD`, uma senha aleatória é impressa uma vez no console e a troca é exigida no primeiro acesso.

### Com Docker

```bash
docker compose up --build
```

O banco fica no volume `dados` (`/app/data`). Sem o volume, os dados se perdem a cada deploy.

### Variáveis de ambiente

| Variável | Para quê |
|---|---|
| `OPERADOR_LOGIN`, `OPERADOR_NOME`, `OPERADOR_PASSWORD` | Cria o Operador na primeira execução, se ainda não existir nenhum usuário |
| `PORT` | Porta do servidor (padrão `3000`) |
| `GDRIVE_FOLDER_ID`, `GDRIVE_CLIENT_ID`, `GDRIVE_CLIENT_SECRET`, `GDRIVE_REFRESH_TOKEN` | Backup diário no Google Drive (opcional, veja abaixo) |

## Produção e backup

O deploy é feito no **Coolify**, a partir da branch `main`, com o `Dockerfile` do projeto. O deploy por Git **não envia o banco**: ele só recebe as migrações novas.

O banco é salvo **todo dia às 00:00 (Brasília)** em uma pasta do Google Drive, com cópia consistente, verificação de integridade, compactação e retenção de 30 dias. A configuração, a restauração e a organização das credenciais estão em [`docs/BACKUP-DRIVE.md`](docs/BACKUP-DRIVE.md).

## Testes

```bash
npm test           # 134 testes: domínio, migrações, permissões por rota, metas do cargo e exportação
npm run lint       # verificação de tipos (tsc)
```

## Estrutura

```text
.
├── server.ts                 # Servidor Express (API + arquivos estáticos)
├── src/
│   ├── domain/               # Regras puras e testadas (redistribuição, metas, permissões…)
│   ├── server/               # Banco, migrações, rotas, exportação e seeds do contrato
│   ├── components/           # Telas e modais (acompanhamento, contratos, importação…)
│   ├── ui/ · styles/         # Design system, tema claro/escuro
│   ├── pages/ · auth/        # Login e contexto de sessão
│   └── services/api.ts       # Cliente da API
├── public/                   # Fontes e identidade visual
├── scripts/backup-drive.mjs  # Backup diário do banco para o Drive
├── docs/                     # Backup, guia de exportação do PEC e prints
├── Dockerfile · docker-compose.yml
└── CLAUDE.md                 # Contexto para sessões de trabalho com o Claude Code
```

## Documentação

- [Backup automático no Google Drive](docs/BACKUP-DRIVE.md)
- [Exportação de produção do e-SUS PEC](docs/pec/LEIA-ME.md)

---

<div align="center">
<sub>Prefeitura Municipal de Ubatuba · Secretaria Municipal de Saúde</sub>
</div>

# Prompt para o Claude Code — Sistema de acompanhamento da produção da saúde

Você é responsável por desenvolver um sistema web completo para a Secretaria Municipal de Saúde de Ubatuba. Atue como engenheiro de software full stack e designer de produto. Implemente a aplicação, o banco de dados, as regras de negócio e as telas funcionais. Não entregue somente um plano, um protótipo visual ou telas com dados estáticos.

## 1. Objetivo e contexto

O sistema substituirá planilhas usadas para acompanhar as metas e a produção dos profissionais da rede de saúde, por contrato, lote, unidade, equipe, cargo, profissional e competência mensal.

Precisamos cadastrar os profissionais e suas lotações em cada mês, lançar a produção de cada semana, acompanhar o total mensal e redistribuir o saldo ainda não produzido pelas semanas restantes. A gestão deve conseguir identificar o andamento do serviço, as metas atingidas e os lançamentos pendentes.

O ponto de partida é o Contrato de Gestão 69/2025, mas a estrutura deve admitir outros contratos, anos e competências. Não deixe o funcionamento preso a janeiro de 2026.

Os lotes iniciais são:

| Lote | Área |
| --- | --- |
| I | Atenção Primária à Saúde |
| II | Atenção Especializada |
| III | Rede de Urgência e Emergência |
| IV | Proteção e Bem-Estar Animal |

Os arquivos de referência, se fornecidos na pasta do projeto, serão as planilhas `LOTE_I_69_2025_JANEIRO_2026.xlsx` e `LOTE_II_69_2025_JANEIRO_2026.xlsx`, o relatório CNES de janeiro/2026 e o documento de metas do processo. Analise os arquivos disponíveis para entender as atividades e a organização dos quadros. Não invente nomes, equipes ou metas quando os arquivos estiverem ausentes. O cadastro manual e o sistema devem funcionar mesmo sem esses anexos.

## 2. Antes de implementar

1. Inspecione o repositório, suas instruções, a aplicação existente, as dependências e os arquivos de referência.
2. Se houver um projeto existente, preserve sua arquitetura e aproveite os componentes adequados. Não reescreva tudo sem necessidade.
3. Se o repositório estiver vazio, monte uma aplicação full stack com TypeScript, interface React, banco PostgreSQL e migrações. Escolha versões compatíveis e confira a documentação oficial das dependências durante a implementação.
4. Apresente um plano curto e prossiga com a execução. Resolva decisões comuns de implementação sem interromper a cada etapa.
5. Pergunte somente quando faltar uma decisão que impeça uma implementação correta. Nunca transforme uma suposição em dado oficial.
6. Não publique a aplicação, não apague dados existentes e não envie mensagens a terceiros sem instrução expressa.

## 3. Estrutura dos cadastros

### Contratos e lotes

Permita cadastrar e editar contratos, número do processo, título, vigência, lotes e documentos de referência. Uma regra de metas deve ter versão, período de validade e escopo. Alterar a regra vigente não pode modificar automaticamente competências anteriores.

Um documento de planejamento ou referência não comprova, sozinho, que suas metas estavam vigentes em um mês passado. A aplicação deve permitir que o gestor escolha a versão usada na competência, sem inferir vigência retroativa pelo nome do arquivo.

### Competências mensais

Permita criar competências como Janeiro/2026, Fevereiro/2026 e assim por diante. Estados: em preparação, aberta e encerrada.

Ao abrir um mês, permita selecionar contrato, lotes, unidades participantes, equipes, profissionais e versões das metas. Deve existir uma ação para copiar a configuração de outro mês, com prévia das inclusões, alterações e saídas.

Copiar uma competência deve trazer cadastros, lotações e metas selecionadas, mas nunca copiar produção, situação de encerramento ou saldo não cumprido do mês anterior. A população dos ACS pode ser trazida como sugestão explicitamente identificada, para confirmação.

Cadastros globais não devem ser duplicados a cada mês. Crie vínculos e configurações mensais que preservem o histórico daquela competência.

### Unidades e estabelecimentos

Campos: nome, CNES do estabelecimento quando houver, tipo de serviço, situação e associação ao contrato/lote na competência. Permita serviços sem CNES informado, sem fabricar um código para preencher o campo.

Preserve CNES como texto de sete dígitos quando informado. Uma UBS e um pronto atendimento com nome semelhante são estabelecimentos distintos e não devem ser mesclados automaticamente.

### Equipes

Campos: nome completo da equipe, código local, INE quando houver, tipo e unidade. Exemplos de tipos: ESF, ESB, eMulti e EMAD.

Preserve o INE como texto de dez dígitos, incluindo zeros à esquerda. Uma unidade pode ter várias equipes; não confunda unidade com equipe. Equipes também podem mudar de composição entre competências.

### Cargos e profissionais

Cadastre cargos com nome e CBO quando disponível. Cadastre profissionais pelo nome completo e situação. Use identificadores internos no banco, mas não apresente códigos anônimos no lugar dos nomes.

Um profissional pode possuir mais de um vínculo. Em cada competência, registre unidade, equipe, cargo/CBO, carga horária e datas de entrada e saída do vínculo. Não replique uma meta integral em várias lotações apenas porque o nome aparece mais de uma vez.

Não crie uma conta de acesso automaticamente para cada profissional cadastrado. Profissional acompanhado e usuário do sistema são entidades distintas.

O CNES identifica o estabelecimento; não trate esse número como identificador individual do servidor. O CNS não é necessário para este acompanhamento. Não implemente buscas nominais externas para obter identificadores pessoais. A vinculação deve funcionar com os dados fornecidos e conferidos pela gestão.

## 4. População vinculada a cada ACS

Para cada vínculo de ACS na competência, inclua um campo numérico chamado **População vinculada**.

- Mostre o campo acima do nome do ACS no quadro de acompanhamento.
- Permita cadastrar, editar e consultar o valor por mês e lotação.
- Aceite apenas inteiros não negativos. Vazio significa não informado; não converta vazio em zero.
- Não estime a população a partir do nome, do cargo, da unidade ou de uma média municipal.
- Alterar a população de um mês não deve alterar meses anteriores.
- Não some populações de profissionais como se fossem habitantes distintos sem informação que descarte sobreposição territorial.
- Não ajuste as metas de visitas automaticamente em função da população. Uma fórmula desse tipo só poderá existir se for cadastrada expressamente como regra pela gestão.
- Não calcule cobertura populacional dividindo número de visitas por população: visitas podem ser repetidas para a mesma pessoa. Um indicador de pessoas distintas atendidas exigiria dados próprios que este sistema não coleta.

Considere ACS tanto os cargos explicitamente cadastrados nessa categoria quanto os CBOs 515105 e 322255 presentes nas referências, com possibilidade de revisão dessa associação no cadastro.

## 5. Cadastro de atividades e metas

Permita cadastrar modelos de metas por cargo, serviço e jornada de referência. Cada atividade deve possuir um código estável, descrição, periodicidade, quantidade quando definida, natureza individual ou compartilhada e versão da regra.

A unidade de medida deve existir internamente para garantir cálculos corretos, mas não deve aparecer como uma coluna adicional nas telas de acompanhamento. Use descrições de atividade claras, como visitas domiciliares, consultas agendadas e reuniões de equipe.

Para ACS, o quadro deve contemplar:

1. Visita domiciliar.
2. Grupo educativo.
3. Reunião de equipe.
4. Demandas da unidade.
5. Total informado na referência.

Uma atividade sem quantidade definida deve permanecer sem quota automática. Isso não significa meta zero nem produção dispensada. Permita registrar produção e, quando autorizado, definir uma meta local para o mês.

Se a jornada do vínculo diferir da jornada do modelo, não faça proporcionalização automática. Apresente as jornadas no cadastro e permita ao responsável definir a meta mensal. Registre alterações e seus autores.

O total informado é um resumo, nunca um segundo lançamento de produção. Configure quais atividades o compõem. Não inclua nesse total, sem regra explícita, atividades qualitativas ou de natureza incompatível. Não some o total novamente aos seus componentes.

Metas de equipe devem ser cadastradas uma única vez para a equipe e competência. Exemplo: uma reunião mensal da eMulti não se transforma em uma reunião mensal por funcionário.

Separe metas quantitativas, atividades sem quota e requisitos qualitativos. Não converta obrigações qualitativas em pontuações ou percentuais inventados. Indicadores oficiais populacionais, como indicadores de saúde bucal, não devem ser confundidos com o cumprimento de uma meta de produção; sua implementação exigirá regras e denominadores próprios.

## 6. Organização do acompanhamento

O fluxo principal deve ser:

**Competência → Contrato/lote → Unidade → Cargo → Profissional → Atividades.**

Dentro de cada unidade, separe visualmente os cargos e apresente um quadro próprio para cada profissional. Mostre nome, equipe, INE quando informado, CBO e carga horária. Para ACS, mostre a população vinculada acima do nome.

Cada atividade quantitativa deve apresentar:

| Atividade | Meta de referência | Periodicidade | Meta mensal | Meta S1 | Produção S1 | Meta S2 | Produção S2 | Meta S3 | Produção S3 | Meta S4 | Produção S4 | Produção mensal | Falta cumprir | Cumprimento |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

Os campos de produção devem ser facilmente distinguíveis dos campos calculados. A edição da meta mensal deve depender de permissão e ficar registrada no histórico. Permita usar a referência sem impedir o ajuste autorizado da meta de trabalho.

Não exiba como colunas do acompanhamento nem das exportações usuais:

- ID anônimo.
- Meta aplicável ao vínculo.
- Unidade de medida.
- Enquadramento.
- Página do relatório.
- Registro na equipe.
- Observações.

Metadados de origem necessários à conferência devem ficar restritos à importação e à auditoria. Ao concluir uma importação, gere um resumo com arquivo, competência, páginas de origem, quantidades importadas e pendências. Não espalhe essas informações pelos quadros de produção.

## 7. Divisão em quatro semanas

Neste sistema, o mês será organizado em quatro períodos de acompanhamento:

- Semana 1: dias 1 a 7.
- Semana 2: dias 8 a 14.
- Semana 3: dias 15 a 21.
- Semana 4: dia 22 até o último dia do mês.

Use o calendário real para determinar o último dia, incluindo fevereiro e anos bissextos. Esses períodos são uma convenção de gestão e não devem ser apresentados como quatro semanas de sete dias.

Para o modo solicitado:

- Meta originalmente semanal: meta mensal = referência semanal × 4.
- Meta originalmente mensal: mantenha a quantidade mensal e distribua entre os quatro períodos.
- Meta sem quantidade: não crie uma quota até que a gestão a defina.

Preserve a referência original e a regra de conversão usada. Não aplique multiplicadores de dias úteis ou proporcionalizações adicionais automaticamente.

## 8. Redistribuição automática do saldo

Implemente o cálculo em um serviço de domínio, usado tanto pelo backend quanto pelos resultados exibidos. Não mantenha cálculos divergentes em cada tela.

Para quantidades inteiras, use este algoritmo de projeção, em ordem cronológica:

```text
saldoProjetado = metaMensal

para i de 1 até 4:
    periodosRestantes = 5 - i
    metaProjetada[i] = teto(max(saldoProjetado, 0) / periodosRestantes)

    se producao[i] foi informada, inclusive quando for zero:
        saldoProjetado -= producao[i]
    senão:
        saldoProjetado -= metaProjetada[i]
```

Usar a meta de uma semana sem lançamento serve apenas para projetar as semanas seguintes. Nunca contabilize essa projeção como produção realizada.

O resultado deve ser:

| Situação de uma atividade | S1 | S2 | S3 | S4 |
| --- | --- | --- | --- | --- |
| Meta mensal 160, sem lançamentos | 40 | 40 | 40 | 40 |
| Produção da S1 informada como 15 | 40 | 49 | 48 | 48 |
| S1 = 15 e S2 = 0 | 40 | 49 | 73 | 72 |
| Meta mensal 80, sem lançamentos | 20 | 20 | 20 | 20 |
| Meta mensal 80, produção S1 = 0 | 20 | 27 | 27 | 26 |

A redistribuição é sempre da mesma atividade, do mesmo vínculo e do mesmo mês. Não use excesso de reuniões para compensar visitas. Não transfira automaticamente saldos para outro profissional, outra unidade ou outro mês.

Se a produção superar a meta, mantenha a produção real, apresente o excedente e limite o saldo a zero. O cumprimento numérico pode superar 100%; a parcela visual preenchida de uma barra pode ser limitada a 100%, com o excedente explicitado.

Cálculos de acompanhamento:

```text
producaoMensal = soma apenas das producoes efetivamente informadas
faltaCumprir = max(metaMensal - producaoMensal, 0)
cumprimento = producaoMensal / metaMensal, quando a meta for positiva
```

Não divida por zero. Vazio, zero e ausência de meta são estados diferentes. Mostre que uma produção ainda não foi lançada, em vez de tratá-la como produção zero confirmada.

Recalcule as projeções ao lançar ou corrigir uma semana e preserve o histórico das alterações. Identifique as metas futuras como projeções. Valores e planos já encerrados devem permanecer rastreáveis; uma revisão autorizada deve criar uma nova versão, não apagar o plano anterior.

O sistema acompanha o cumprimento e mantém pendências visíveis; ele não garante que o serviço foi realizado apenas porque redistribuiu uma quantidade.

## 9. Lançamento, revisão e encerramento

Permita lançamentos individuais e em grade, com navegação por teclado e colagem de valores de uma planilha. No celular, use quadros compactos por profissional, com seleção da semana, sem obrigar a navegar por uma tabela larga.

Valide valores no servidor. Para atividades de contagem, aceite inteiros não negativos. Evite duplo lançamento: o valor semanal representa o total daquela atividade na semana, e uma edição substitui a versão anterior com auditoria, não soma novamente o valor inteiro.

Permita salvar, editar e corrigir produções enquanto houver autorização. Mostre claramente quando o salvamento terminou, quando falhou e quando outro usuário alterou o mesmo registro. Não sobrescreva silenciosamente uma edição concorrente.

Permita encerrar semanas e competências. Meses encerrados ficam em consulta. Reabrir um mês ou corrigir um lançamento fechado exige perfil autorizado e registro do motivo. Não impeça encerrar um mês com saldo pendente: preserve a pendência em vez de inventar produção ou esconder o resultado.

## 10. Painéis, gráficos e consulta histórica

Implemente filtros conectados de competência, contrato, lote, unidade, equipe, cargo e profissional. Preserve os filtros ao navegar entre lista e detalhe.

### Visão do profissional

- Atividades e metas do mês.
- Produção e metas projetadas nas quatro semanas.
- Percentual cumprido e saldo por atividade.
- Gráfico de cumprimento versus restante por atividade.
- Gráfico de evolução semanal distinguindo produção registrada e meta projetada.
- Histórico de meses, cargos, lotações e, para ACS, população vinculada.

### Visão da unidade e da gestão

- Quantidade de profissionais distintos e quantidade de vínculos, com rótulos diferentes.
- Quantidade de atividades com meta definida, atingidas e ainda a atingir.
- Lançamentos pendentes e atividades sem quota configurada.
- Produção consolidada por atividade comparável.
- Filtros e acesso direto aos profissionais que compõem cada resultado.
- Comparação entre meses, mantendo as metas e configurações próprias de cada competência.

Não some visitas, consultas, reuniões, procedimentos e oficinas em um volume genérico de produção. Não some totais impressos e suas parcelas. Consolidar quantidades exige a mesma atividade, medida, periodicidade e regra compatível. Para uma visão geral, use contagem de metas atingidas/pendentes e explicite o denominador.

Não crie notas de desempenho, rankings punitivos ou classificações arbitrárias. População não informada não pode aparecer como zero. Comparações históricas devem indicar quando houve mudança na meta ou na composição da equipe.

Todos os gráficos devem usar os dados persistidos e reagir aos lançamentos reais. Não use números fictícios em painéis de produção.

## 11. Importação e exportação

Implemente importação de CSV e XLSX com prévia, mapeamento de colunas, validação por linha e confirmação antes da gravação definitiva. Ofereça modelos para baixar.

Trate os arquivos existentes como referência de migração. Uma linha de total ou uma fórmula de resumo não é um profissional nem um novo lançamento. Preserve o significado de células vazias e zeros ao importar produção e população.

A importação deve:

1. Identificar competência, unidades, equipes, cargos e vínculos.
2. Detectar registros repetidos e permitir revisar correspondências de profissionais.
3. Não mesclar pessoas automaticamente apenas porque possuem o mesmo nome.
4. Não confundir um vínculo adicional com uma pessoa nova, nem eliminar vínculos legítimos.
5. Ser idempotente: importar novamente o mesmo arquivo na mesma competência não duplica cadastros nem produção.
6. Registrar o arquivo e o resultado da operação e permitir desfazer um lote de importação dentro das regras de histórico e permissões.

Preveja a importação do relatório CNES em PDF com extração de texto, identificação de cabeçalhos e revisão dos resultados. Se for necessário OCR, use um processamento real e apresente trechos que precisam de conferência. Nunca declare leitura concluída se não houve extração. Se o ambiente não oferecer OCR, informe essa limitação e mantenha os caminhos manual, CSV e XLSX plenamente funcionais.

Mantenha rastreabilidade interna da página e posição de origem para conferência da importação, mas não inclua essas colunas no acompanhamento usual. Não deduza profissionais para páginas ausentes.

Exporte XLSX e relatórios PDF por competência, lote, unidade, cargo ou profissional, com nomes, metas, produção, saldos, população dos ACS quando informada e gráficos pertinentes. Respeite os campos removidos. A exportação deve usar exatamente as mesmas regras dos painéis.

## 12. Usuários, acesso e histórico

Perfis mínimos:

- Administrador: usuários, permissões e configurações gerais.
- Gestor: contratos, competências, versões das metas e visão consolidada.
- Responsável de unidade: unidades autorizadas, população dos ACS e produção permitida.
- Consulta: leitura e relatórios autorizados.

Imponha o escopo de acesso no backend, incluindo APIs, downloads e arquivos importados. Não confie somente em esconder botões.

Use autenticação real, sessões seguras, proteção de credenciais e validação de uploads. Não deixe dados de produção apenas no navegador. Registre autor, data, valor anterior e novo valor nas alterações relevantes. Desativar um profissional ou uma unidade não deve apagar sua produção histórica.

Não publique listagens de servidores sem autenticação. O escopo é a produção agregada dos profissionais, não prontuários ou cadastros de pacientes.

## 13. Interface e experiência

Crie uma interface em português do Brasil, moderna, limpa, institucional e responsiva. Use hierarquia visual clara, contraste adequado, tipografia legível e ícones discretos. Permita alternar entre tema claro e escuro com cores consistentes.

A competência selecionada deve permanecer evidente no cabeçalho. Mostre o contexto da unidade e equipe. Evite telas com centenas de quadros abertos simultaneamente: use busca, filtros, expansão por cargo e carregamento gradual, mantendo o acesso fácil a todos.

Fluxo principal:

1. Criar ou abrir a competência.
2. Selecionar unidades e conferir seus profissionais.
3. Definir ou confirmar as metas do mês e a população dos ACS.
4. Lançar a produção semanal.
5. Acompanhar gráficos, projeções e saldos.
6. Revisar e encerrar a competência.

Implemente estados de carregamento, vazio, erro, salvamento e acesso negado. Confirmações devem ser usadas para exclusões e operações que afetem histórico; tarefas rotineiras não devem exigir uma sequência de modais.

## 14. Engenharia e dados

Modele entidades equivalentes a contrato, lote, unidade, equipe, cargo, profissional, vínculo mensal, população mensal do ACS, modelo de meta versionado, meta mensal de atividade, período semanal, produção semanal, usuário, permissões, importação e auditoria.

Use chaves, relacionamentos, índices e restrições de unicidade adequados. Valide transações, permissões e concorrência. Cadastros e alterações mensais devem persistir depois de reiniciar a aplicação. Faça migrações e configure backups do banco e dos arquivos de origem.

Centralize regras de cálculo e use a mesma implementação nas telas e exportações. Utilize datas e competências sem deslocamentos por fuso horário; a referência de operação é America/Sao_Paulo.

Se já houver tecnologias de autenticação, componentes ou gráficos no repositório, aproveite-as quando adequadas. Evite serviços pagos obrigatórios para o funcionamento básico. Entregue configuração de ambiente, comandos de desenvolvimento e uma opção documentada de execução com aplicação e banco, como Docker Compose.

## 15. Testes e critérios de aceite

Escreva testes significativos para cálculos, persistência e permissões. Verifique, no mínimo:

1. Meta semanal 40 gera meta mensal 160 e projeção inicial 40/40/40/40.
2. Produção S1 = 15 gera projeções 49/48/48 nas semanas restantes e saldo real mensal 145.
3. Produções S1 = 15 e S2 = 0 geram projeções S3 = 73 e S4 = 72.
4. Meta mensal 80 permanece 80 e começa em 20/20/20/20.
5. Na meta mensal 80, S1 = 0 gera 27/27/26 nas seguintes.
6. Excesso de produção não produz metas ou saldos negativos.
7. Semana vazia não se torna produção zero confirmada nem produção projetada realizada.
8. Meta zero ou ausente não causa divisão por zero nem falso cumprimento.
9. Total informado não duplica produção ou contagem de metas nos painéis.
10. Reunião mensal da equipe é cadastrada uma única vez, mesmo com vários profissionais.
11. População vazia e população zero são preservadas como valores diferentes.
12. Alterar população, lotação ou modelo de meta em um mês não altera competências anteriores.
13. Copiar um mês não copia produção nem saldo pendente.
14. Profissional com vários vínculos permanece identificado sem duplicação indevida de metas.
15. Nova importação do mesmo arquivo não duplica dados.
16. Homônimos exigem revisão em vez de fusão automática.
17. Responsável de uma unidade não acessa ou altera dados de outra sem permissão.
18. Competência encerrada bloqueia edição e uma reabertura autorizada deixa histórico.
19. Edições concorrentes não causam perda silenciosa de lançamentos.
20. Gráficos e exportações refletem os mesmos dados e cálculos das telas.

Teste também a navegação real no navegador, a grade no desktop e os quadros no celular. Cadastros, filtros, formulários e ações devem funcionar de ponta a ponta. Use dados fictícios identificados somente no ambiente de demonstração; não preencha uma base real com exemplos.

## 16. Entrega

Implemente em etapas, começando pelo fluxo completo de cadastro da competência, lotações, população dos ACS, metas, lançamentos e acompanhamento. Em seguida complete importações, exportações, permissões e fechamento, sem deixar ações aparentando funcionamento quando ainda forem apenas demonstrações.

Entregue o código executável, migrações, instruções de ambiente, testes e um README com os fluxos de uso e a regra de redistribuição. Informe os arquivos alterados, os testes executados e qualquer limitação concreta remanescente.

Comece agora pela inspeção do repositório e dos anexos disponíveis, apresente um plano breve e implemente o sistema até obter uma versão funcional de ponta a ponta.

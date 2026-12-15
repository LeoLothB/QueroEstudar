# QueroEstudar

QueroEstudar é uma aplicação web para organização da rotina acadêmica. O front-end reúne calendário, grade de horários, disciplinas, anotações e materiais; a API Node.js/Express oferece cadastro e login com persistência no PostgreSQL.

O projeto usa tema escuro, identidade visual em tons de laranja e uma interface adaptada para computador e dispositivos móveis.

## Funcionalidades atuais

### Acesso

- Tela de entrada com formulário de e-mail e senha.
- Tela de cadastro com nome completo, e-mail e confirmação de senha.
- Links de navegação entre entrada e cadastro.
- Sair pela página de configurações.

As telas de cadastro e login usam a API PostgreSQL (`/api/auth/cadastro` e `/api/auth/login`). O token de login fica na `sessionStorage` durante a sessão do navegador.

### Início

- Próximos eventos do calendário e mini calendário mensal com o dia atual destacado.
- Horários de aula do dia atual.
- Prateleiras horizontais com anotações e materiais adicionados recentemente.

### Calendário

- Visualização mensal e semanal.
- Navegação entre meses, semanas e retorno ao dia atual.
- Criação, edição e exclusão de eventos.
- Título, horário opcional, cor e observações em cada evento.
- Filtro de eventos por categorias.
- Criação e gerenciamento de categorias.
- Reordenação de categorias com arraste ou por botões.
- Indicadores de eventos no calendário.
- Eventos destacados por data na visualização semanal.
- Navegação direta a uma data por meio do parâmetro `date` na URL.
- Persistência no `localStorage` do navegador.

### Horários de aula

- Grade semanal com destaque do dia atual.
- Linha indicadora da hora atual.
- Cadastro, edição e exclusão de horários.
- Cadastro, edição e exclusão de disciplinas.
- Nome, professor, sala/local e cor para cada disciplina.
- Configuração de dia da semana e horários de início e término.
- Filtro dos dias exibidos na grade.
- Atalhos para mostrar todos os dias, dias úteis ou apenas dias com aulas.
- Resumo da carga horária semanal e da quantidade de aulas.
- Opção para limpar todos os horários.
- Persistência no `localStorage` do navegador.

### Menu lateral e notificações

- Menu lateral compartilhado pelas páginas internas.
- Página ativa indicada na navegação.
- Menu recolhível no computador.
- Preferência de recolhimento persistida no navegador.
- Menu em painel sobreposto em telas menores.
- Fundo escuro de fechamento no modo móvel.
- Fechamento do menu com o botão, o fundo ou a tecla `Escape`.
- Notificações para eventos do calendário nos próximos sete dias.
- Lembretes para aulas futuras da grade nos próximos sete dias, com disciplina e horário.
- Contador de notificações não lidas.
- Ação para marcar todas as notificações como lidas.
- Clique em um lembrete para abrir os horários; notificações de eventos abrem o calendário na data correspondente.

### Anotações

- Criação, edição e exclusão de notas com título, disciplina e conteúdo.
- Disciplinas vindas do cadastro de Horários de aula, com a cor de cada uma nos cartões.
- Busca por palavras-chave em título, conteúdo e disciplina, sem diferenciar acentos nem maiúsculas, com destaque dos trechos encontrados.
- Filtro por disciplina, com contagem de notas e opção "Sem disciplina".
- Ordenação por mais recentes, mais antigas ou título (A–Z), com a preferência lembrada.
- Aviso de alterações não salvas ao fechar o editor e confirmação antes de excluir.
- Atalho `Ctrl+S` (ou `Cmd+S`) para salvar dentro do editor.
- Aviso "Sem conexão. Não foi possível salvar as alterações no servidor." quando a conexão cai durante a edição (UC-005). A constante `requireConnection` em `anotacoes.js` desativa essa trava enquanto o app usa só o `localStorage`.
- Persistência no `localStorage` do navegador.

#### Escrita à mão (caneta)

O editor funciona como um bloco de notas de celular: a mesma página aceita texto digitado e desenho à mão.

- **Texto**: digitação normal pelo teclado.
- **Caneta**: escrita e desenho livres, com 6 cores e 3 espessuras.
- **Marca-texto**: traço translúcido que pode ser passado por cima do texto digitado.
- **Borracha**: apaga o traço inteiro que for tocado.
- Desfazer e refazer (`Ctrl+Z` / `Ctrl+Y` nos modos de desenho) e apagar todo o desenho, com confirmação.
- A página cresce conforme o texto ou o desenho avançam para baixo.
- Funciona com mouse, caneta stylus e toque. Com um dedo desenha; com dois dedos rola a página. O botão **Dedo** (aparece em telas de toque) desliga o desenho com o dedo, deixando só a caneta desenhar e o dedo apenas rolando.
- Os cartões da listagem mostram uma miniatura do desenho.
- Botão de **tela cheia** no editor (usa a tela cheia do navegador quando disponível; senão o editor ocupa toda a janela).
- Formatação do texto: fonte (padrão, serifada, monoespaçada, arredondada e manuscrita), tamanho de 12 a 40 e espaçamento entre linhas. A formatação vale para a nota inteira, fica guardada nela (campo `format`) e a última escolhida é usada nas notas novas.
- Os traços são guardados como vetores junto da nota (campo `strokes`) e escalam com a largura da página. Notas antigas, sem desenho, continuam abrindo normalmente.
- A busca considera apenas o texto digitado, não o desenho.

### Configurações

- Página dedicada às preferências da conta.
- Área de saída com retorno imediato à tela de entrada.

### Biblioteca

- Upload de PDFs e apresentações, com limite por arquivo e de armazenamento, busca e filtros por disciplina.
- Os PDFs têm miniaturas da primeira página geradas localmente com PDF.js; os arquivos PPTX usam uma capa identificada pelo tipo e podem ser baixados para abrir em um aplicativo compatível.
- Os arquivos da biblioteca ficam no IndexedDB do navegador (`queroestudar.library`). A geração das miniaturas não envia o conteúdo a serviços externos.

## Armazenamento local

As páginas de calendário, horários, anotações, materiais e preferências ainda persistem no navegador. Cadastro e autenticação são enviados à API e gravados no PostgreSQL. As principais chaves locais são:

| Chave | Conteúdo |
| --- | --- |
| `queroestudar.calendar-events` | Eventos do calendário |
| `queroestudar.calendar-categories` | Categorias e ordem das categorias |
| `queroestudar.notes` | Anotações de estudo |
| `queroestudar.notes-sort` | Ordenação escolhida na página de anotações |
| `queroestudar.notes-text-prefs` | Última fonte, tamanho e espaçamento usados nas anotações |
| `queroestudar.notes-ink-prefs` | Cor, espessura e uso do dedo na caneta das anotações |
| `queroestudar.disciplines` | Disciplinas cadastradas |
| `queroestudar.class-schedules` | Horários das aulas |
| `queroestudar.schedule-visible-days` | Dias visíveis na grade semanal |
| `queroestudar.sidebar-collapsed` | Estado recolhido do menu lateral |
| `queroestudar.read-notifications` | IDs das notificações já lidas |
| `queroestudar.remembered-email` | E-mail lembrado pelo login |

O token e os dados públicos do usuário autenticado ficam na `sessionStorage` (`queroestudar.token` e `queroestudar.logged-user`). O e-mail lembrado fica na `localStorage`. Os dados dos módulos ainda locais permanecem no navegador que os criou e não são sincronizados entre dispositivos.

O esquema PostgreSQL está em `banco.sql`. A API de autenticação consulta esse banco; calendário, horários, notas e materiais ainda não foram migrados para persistência remota.

## Tecnologias

- HTML5 sem frameworks.
- CSS3, incluindo tema responsivo e estilos específicos das páginas internas.
- JavaScript puro para calendário, grade de horários, menu e notificações.
- Node.js, Express e `pg` para a API e acesso ao PostgreSQL.
- `localStorage` e IndexedDB para os módulos do front-end ainda não ligados à API.
- Elementos nativos como `<dialog>` para os formulários e confirmações.
- SVG para ícones e marca da aplicação.

O front-end não requer processo de build. As dependências da API são gerenciadas pelo npm. O PDF.js é incluído como arquivos estáticos em `assets/pdfjs/`, acompanhado pela licença Apache 2.0.

## Estrutura do projeto

```text
.
├── login.html                 # Tela de login
├── cadastro.html              # Tela de cadastro
├── styles.css                 # Estilos globais e responsivos
├── sidebar.js                 # Menu, menu móvel e notificações
├── README.md
├── banco.sql                  # Esquema PostgreSQL
├── package.json               # Dependências e comandos da API
├── backend/
│   └── routes/
│       ├── server.js          # API de cadastro, login e saúde
│       ├── db.js              # Pool de conexões PostgreSQL
│       └── .env.example       # Modelo de configuração local
├── scripts/
│   ├── login.js                # Comportamentos da tela de login
│   └── cadastro.js             # Comportamentos do cadastro
├── assets/
│   ├── icons/
│   │   └── logo.svg           # Identidade visual
│   ├── pdfjs/                 # Renderizador local de prévias PDF
│   │   ├── pdf.min.js
│   │   ├── pdf.worker.min.js
│   │   └── LICENSE
│   └── images/
│       └── .gitkeep
└── app/
    ├── pages/
    │   ├── dashboard.html     # Página inicial da área interna
    │   ├── calendario.html    # Interface do calendário
    │   ├── horarios.html      # Interface da grade semanal
    │   ├── anotacoes.html     # Notas, busca e filtros
    │   ├── biblioteca.html    # Biblioteca de arquivos
    │   └── configuracoes.html # Conta e saída
    └── scripts/
        ├── anotacoes.js       # Notas, busca, filtros e editor
        ├── anotacoes-caneta.js # Caneta, marca-texto, borracha e histórico
        ├── biblioteca.js      # Comportamentos da biblioteca
        ├── calendario.js      # Eventos, categorias e visualizações
        ├── dashboard.js       # Comportamentos da página inicial
        ├── horarios.js        # Disciplinas e horários
        └── configuracoes.js   # Comportamentos das configurações
```

## Como executar

### Front-end

1. Abra `login.html` diretamente no navegador.
2. Na tela de entrada, use o botão **Entrar** para acessar a área interna.
3. Também é possível iniciar pela área interna:
   - `app/pages/dashboard.html`
   - `app/pages/calendario.html`
   - `app/pages/horarios.html`

Para uma experiência semelhante a um servidor web, abra a pasta do projeto com a extensão **Live Server** do VS Code ou sirva o diretório por meio de um servidor estático.

### API e PostgreSQL

1. Instale e inicie o PostgreSQL.
2. No pgAdmin, crie o banco `queroestudar`, conecte-se a ele, abra o Query Tool e execute `banco.sql`.
3. Configure `backend/routes/.env` com os dados do PostgreSQL. Use `backend/routes/.env.example` como referência; a porta padrão do PostgreSQL é `5432`.
4. Na raiz do projeto, instale as dependências e inicie a API:

   ```powershell
   npm install
   npm start
   ```

5. Verifique a conexão em `http://localhost:3000/api/health`.

As rotas de cadastro e login da API ficam em `/api/auth/cadastro` e `/api/auth/login`; a conexão pode ser conferida em `/api/health`. As telas de cadastro e login chamam essas rotas. Os módulos acadêmicos ainda usam armazenamento local.

## Testes

Na raiz do projeto, execute os testes Jest:

```powershell
npm test
```

Para manter o Jest observando alterações nos arquivos de teste:

```powershell
npm run test:watch
```

Para gerar o relatório de cobertura:

```powershell
npm run test:coverage
```

Os testes Cypress precisam da aplicação disponível em `http://localhost:3000`. Em um terminal, inicie o servidor:

```powershell
npm start
```

Em outro terminal, execute os testes E2E:

```powershell
npm run test:e2e
```

Para abrir o Cypress com a interface gráfica:

```powershell
npm run test:e2e:open
```

O PostgreSQL e o arquivo `backend/routes/.env` precisam estar configurados para iniciar a API.

## Navegação

A área interna usa o mesmo menu lateral em todas as páginas. As preferências de interface são compartilhadas entre elas por meio do `localStorage`.

No computador, o menu pode ser recolhido e a opção é lembrada pelo navegador. Em telas de até 700 px, o menu aparece como painel móvel e pode ser fechado pelo fundo, pelo botão ou pela tecla `Escape`.

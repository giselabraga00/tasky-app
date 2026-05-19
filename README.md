# Plano de Trabalhos — Aplicação independente

Esta é uma conversão inicial do protótipo criado no Canva para uma aplicação web independente em React.

## Funcionalidades incluídas

- Gestão de tarefas
- Subtarefas
- Projetos com cor e descrição
- Diagrama de Gantt
- Registo de horas por tarefa
- Progresso geral
- Exportação para PDF
- Persistência local no browser via LocalStorage
- Sem dependência dos SDKs internos do Canva

## Como executar

1. Instalar Node.js
2. Abrir a pasta do projeto no terminal
3. Executar:

```bash
npm install
npm run dev
```

Depois abrir o endereço indicado pelo Vite, normalmente `http://localhost:5173`.

## Próxima evolução recomendada

Para transformar esta versão num produto profissional/SaaS:

- adicionar autenticação de utilizadores;
- substituir LocalStorage por base de dados real, por exemplo Supabase/Firebase/PostgreSQL;
- criar perfis por empresa/obra;
- acrescentar anexos, relatórios semanais e dashboards;
- criar versão PWA instalável;
- preparar deploy em Vercel/Netlify.

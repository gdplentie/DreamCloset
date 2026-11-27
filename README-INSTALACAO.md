# DreamCloset — instalação da versão integrada

## Requisitos
- Node.js 20 ou superior (o projeto original foi preparado para Node no WSL).
- MySQL Server em execução no Windows.
- Banco existente `dreamcloset` e tabela existente `usuario`.

## 1. Preparar a tabela existente

A tabela `usuario` precisa comportar o hash de senha e impedir e-mails duplicados. Como a tabela estava vazia no momento da integração, execute no MySQL:

```sql
USE dreamcloset;
ALTER TABLE usuario MODIFY senha VARCHAR(255) NOT NULL;
ALTER TABLE usuario ADD UNIQUE KEY uq_usuario_email (email);
```

Não crie nenhuma tabela nova. Se o índice já existir, não execute novamente a segunda instrução.

O usuário MySQL usado pela API também precisa de `DELETE` na tabela para que a funcionalidade de exclusão de conta funcione. Execute com uma conta administrativa, substituindo o host pelo host que já está configurado para o usuário da aplicação:

```sql
GRANT DELETE ON dreamcloset.usuario TO 'app_dreamcloset'@'172.17.4.233';
FLUSH PRIVILEGES;
```

Se o endereço de origem do WSL mudou, use o host atualmente cadastrado no MySQL. Não compartilhe a senha do usuário técnico.

## 2. Configurar o backend

Entre na pasta `backend` e instale as dependências:

```bash
npm install
```

Copie `.env.example` para `.env` e preencha `DB_HOST`, `DB_PASSWORD` e `SESSION_SECRET`. Gere o segredo com:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Mantenha `.env` privado. Não o envie em ZIP nem para repositórios.

Inicie a API:

```bash
npm start
```

A API ficará disponível em `http://localhost:3001`.

## 3. Configurar o frontend

Em outro terminal, entre na pasta `frontend`:

```bash
npm install
npm run dev
```

Abra o endereço mostrado pelo Vite (normalmente `http://localhost:5173`). O Vite encaminha `/api` para o backend na porta 3001.

## 4. Primeiro acesso e testes

Como a tabela `usuario` estava vazia, crie a primeira conta pela tela **Cadastre-se**. Depois teste:
1. Sair e entrar novamente com a conta criada.
2. Atualizar a página e confirmar que a sessão é recuperada.
3. Alterar nome e e-mail nas configurações.
4. Alterar a senha informando a senha atual.
5. Alterar tema escuro, acessibilidade e tamanho da fonte; sair e entrar para verificar a persistência.
6. Cadastrar peças e looks, sair e entrar e confirmar que continuam no guarda-roupa da mesma conta.
7. Criar uma segunda conta e confirmar que ela começa com guarda-roupa local separado.

## Limitações conhecidas
- Roupas, looks, fotos e foto de perfil continuam apenas no `localStorage` do navegador. A separação por ID evita mistura acidental entre contas, mas não é isolamento de segurança contra alguém que tenha acesso às ferramentas do navegador.
- Dados legados armazenados nas chaves antigas sem ID (`dreamcloset_items`, `dreamcloset_looks` etc.) não são migrados automaticamente para uma conta, para evitar atribuí-los à pessoa errada. As chaves antigas são mantidas no navegador, sem serem carregadas pela nova versão.
- Recuperação de senha por e-mail não está implementada porque não há serviço de envio de e-mail configurado.
- A sessão utiliza cookie HttpOnly assinado, com validade de sete dias. Em ambiente de produção, configure HTTPS e `NODE_ENV=production`.
- O hash de senha utiliza `scrypt`, disponível no próprio Node.js; não é necessária dependência adicional para hashing.

# DreamCloset

Guarda-roupa digital: organize suas peças, monte looks e descubra novas combinações!

## Como executar

### 1. Clone o repositório

```bash
git clone git@github.com:gdplentie/DreamCloset.git
cd DreamCloset
```

### 2. Configure o banco de dados

Certifique-se de que o **MySQL Server** está instalado e em execução, com o banco `dreamcloset` configurado.

Configure também o arquivo `backend/.env` com as credenciais e o endereço do MySQL.

### 3. Inicie o frontend

Abra um terminal:

```bash
cd frontend
npm install
npm run dev
```

### 4. Inicie o backend

Abra **outro terminal**, na pasta raiz do projeto:

```bash
cd backend
npm install
npm start
```

Se tudo estiver configurado corretamente, aparecerá:

```text
DreamCloset API disponível na porta 3001
```

### 5. Aproveite!

Acesse o endereço disponibilizado pelo Vite no navegador e aproveite o DreamCloset!
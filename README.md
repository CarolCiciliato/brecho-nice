# BRECHÓ NICE - Projeto Completo (Full-Stack Node.js + SQLite)

Esta versão foi estruturada diretamente na raiz do projeto para evitar erros de diretório no terminal.

## 📁 Estrutura de Arquivos

```
brecho_nice_pronto/
├── app.js               # Backend Node.js / Express
├── package.json         # Arquivo de dependências
├── README.md            # Instruções de instalação
├── database.sqlite      # Gerado automaticamente na primeira execução
├── uploads/             # Pasta onde ficam salvas as fotos cadastradas no admin
└── public/
    ├── index.html       # Interface HTML5 / Tailwind / JavaScript
    └── images/          # Foto da Nice, imagem do brechó e logo
```

## 🚀 Passo a Passo Exato para Rodar sem Erros

1. **Extraia o ZIP**: Extraia o conteúdo deste `.zip` diretamente para uma pasta (ex: `C:\Users\Carol\Desktop\brecho_nice_pronto`).
2. **Abra a pasta no VS Code**:
   - No VS Code, vá em `File > Open Folder...` e selecione a pasta `brecho_nice_pronto`.
   - Abra o terminal do VS Code (`Ctrl + '`).
3. **Instale as dependências**:
   ```bash
   npm install
   ```
4. **Inicie o servidor**:
   ```bash
   node app.js
   ```
5. **Acesse no seu navegador**:
   Abra `http://localhost:3000`

## Categorias e migração do banco

O cadastro permite classificar cada produto por tipo de peça e público. Ao iniciar com `node app.js`, colunas ausentes são adicionadas à tabela existente e os produtos antigos são classificados a partir da categoria, do nome e do segmento já salvos; os demais dados dos produtos são preservados.

Para verificar a aplicação, filtre a vitrine combinando tipo, público, tamanho e busca; no Painel Adm, teste busca e filtros de tipo/público, cadastro e edição. Também confirme que upload ou URL de imagem, carrinho e pedido pelo WhatsApp continuam funcionando.

## 📸 Como adicionar suas imagens
As imagens do Brechó Nice ficam na pasta `public/images/`:
- **Foto da Nice:** `foto da nice.jpg`
- **Imagem do brechó:** `Imagem do brecho.jpg`
- **Logo:** `logo.jpg`

## 🔑 Acesso ao Painel Adm
- **Usuário:** `admin`
- **Senha:** `admin123`

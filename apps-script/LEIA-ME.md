# Backend da Área do Cliente

O backend em produção é o Apps Script "mecatri-laudos" (conta mecatriengenharia@gmail.com), ligado à planilha com as abas Carteira, Painel, Acessos, Clientes, Roadmap e Linha do tempo. Ele também roda o bot do Telegram e os lembretes, então **não deve ser substituído**.

## O que já está publicado (implantação "Área do Cliente v2", mesma URL)
- `AreaCliente.gs`: arquivo novo no projeto, cópia fiel deste repositório.
- `Código.gs`, só 2 linhas mudaram:
  - `doGet`: `dados` chama `dadosPortal_(s, cliente)` e entrou `acao=arquivo` → `arquivoPortal_(s, id, cliente)`.
  - `pedirLink_`: `const acesso = acessoPorEmail_(email) || (ehAdmin_(email) ? { cliente: 'Mecatri (administrador)' } : null);`
- Para voltar atrás: Implantar > Gerenciar implantações > editar > escolher a "Versão 1".

## Regras
- **Download:** o PDF vem da coluna "arquivo" (coluna J) da Carteira. Ele fica privado no Drive: o script confere que a linha é do cliente da sessão e entrega o arquivo. O arquivo precisa estar no Drive da conta da Mecatri (ou compartilhado com ela).
- **Admin:** `mecatriengenharia@gmail.com`. Para incluir outros e-mails, crie a propriedade do script `ADMINS` (separados por vírgula).
- **Validade do acesso:** último vencimento + 6 meses. Vencido, o cliente não entra e o site mostra o aviso.
- **Sessão:** o site derruba o acesso após 30 min sem uso (aviso 2 min antes) e no máximo 12 h após o login; no script, `SESSAO_DIAS = 0.5` (12 h). Implantação "v3".
- **Régua por cliente (opcional):** coluna "Régua (modelo)" em Clientes + abas "Régua" e "Critérios". Sem isso, o site usa a régua padrão.
- **Precificação (opcional, só admin):** aba "Precificação" com a coluna Cliente.

`REFERENCIA-novo-backend.gs` é só referência antiga e não é usado.

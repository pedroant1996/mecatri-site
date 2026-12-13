# Backend da Área do Cliente

O backend em produção é o Apps Script "mecatri-laudos" (planilha com abas Carteira, Painel, Acessos, Clientes, Roadmap, Linha do tempo). Ele também roda o bot do Telegram e os lembretes, então **não deve ser substituído**.

`REFERENCIA-novo-backend.gs` é só uma referência de como o JSON esperado pelo site é montado (admin por e-mail, parâmetro `cliente`, `acessoAte`, régua por cliente). As regras devem ser portadas para o script existente.

O site já funciona sem esses campos: calcula "acesso até" (último vencimento + 6 meses) no navegador e usa a régua padrão.

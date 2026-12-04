# ADR 0021 — Orçamento por medida no Office

**Status:** aceito (2026-12-03). A medida passou para a oferta em 2026-12-04.
**Decisão do dono:** cada oferta diz se é produto ou serviço e como se mede. Com largura e altura de um retângulo e preço de m² na oferta, o total sai na hora. O PDF segue o modelo que a empresa ainda vai enviar. Oferta sem medida usa o preço fechado. Oferta sob consulta não tem número: pede foto ou projeto e chama uma pessoa. A mesma lista vale no site e no WhatsApp.

## Decisão

`service_offerings.kind` é `produto` ou `servico`. `quote_mode` é `none`, `m2` ou `human`. O preço do m² fica em `price_cents` quando o modo é `m2`. `fn_service_quote_amount_cents` é `IMMUTABLE` e é a única conta. `service_quotes.offering_id` grava o total que a função devolveu, com `CHECK` contra essa função. O chat recebe o texto pronto e não recalcula.

Não há interruptor separado. A ferramenta de orçamento aparece quando existe oferta ativa em `m2` ou `human`. A vitrine da Zampell, sem essas ofertas, permanece no prompt de planos. O PDF fica `awaiting_template` até o modelo visual existir. O arquivo não é gerado no pedido do chat.

**Chat do site (2026-12-04):** oferta em m² não abre a medida direto. Pergunta se a pessoa já tem medidas ou projeto (Sim/Não). Não passa para a equipe e pede nome e WhatsApp. Sim pergunta se é projeto ou medidas. Projeto segue o mesmo atendimento. Medidas abrem largura e altura. Depois do total calculado no banco, o chat diz para conversar com o especialista para melhores condições e abre o mesmo atendimento. O botão abre o WhatsApp do cadastro da empresa.

**Contatos do chat (2026-12-04):** ao gravar nome e WhatsApp, o interesse é o clique ou a fala do visitante (ex.: “Quero orçar uma fachada em ACM”). Se a sessão calculou m², o contato também guarda largura, altura e o total que o banco já calculou.

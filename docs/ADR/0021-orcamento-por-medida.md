# ADR 0021 — Orçamento por medida no Office

**Status:** aceito (2026-12-03).
**Decisão do dono:** a tabela de preço é preenchida no painel Office, não no código. Com largura e altura de um retângulo e preço de m² cadastrado, o total sai na hora. O PDF segue o modelo que a empresa ainda vai enviar. Sem medida, ou em item marcado como humano (letra caixa, móvel planejado), não há número: pede foto ou projeto e chama uma pessoa.

## Decisão

`service_quote_rates` guarda o item, a unidade (`m2` ou `human`) e o preço do m² em centavos. `fn_service_quote_amount_cents` é `IMMUTABLE` e é a única conta. `service_quotes` grava o total que a função devolveu, com `CHECK` contra essa função. O chat recebe o texto pronto e não recalcula.

O interruptor `measure_quotes_enabled` começa desligado. A vitrine da Zampell permanece no prompt de planos. O PDF fica `awaiting_template` até o modelo visual existir. O arquivo não é gerado no pedido do chat.

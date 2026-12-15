---
tipo: funil
origem: reconstruida
fonte: "ETAPA_08_REPORT.md e docs/etapa12/vendas.json"
criado: 2026-12-15
atualizado: 2026-12-15
status: em-teste
evidencia: comprovado
confianca: alta
---

# Operação de teste

Entrada com UTM, demonstração, oferta, checkout simulado, evento autenticado, pedido, direito ativo, entrega, acesso, atendimento, relatório e estorno.

Não entregar pelo redirecionamento de sucesso. O servidor deve validar o evento e o produto. Reenvio não pode gerar outro pedido. Um estorno encerra o direito e a licença precisa ser recusada pelo app depois da sincronização. O e-mail preparado continua na fila até que um serviço de envio tenha sido habilitado.

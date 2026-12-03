import { test } from "node:test";
import assert from "node:assert/strict";
import { pediuParaSair, sairDasPromocoes } from "./pedido-de-saida";

test("botão e texto de saída contam; o resto não", () => {
  assert.equal(pediuParaSair({ type: "text", text: "Stop promotions", payload: "Stop promotions" }), "Stop promotions");
  assert.equal(pediuParaSair({ type: "text", text: "STOP" }), "STOP");
  assert.equal(pediuParaSair({ type: "text", text: "unsubscribe." }), "unsubscribe.");
  assert.equal(pediuParaSair({ type: "text", text: "Book now", payload: "Book now" }), null);
  assert.equal(pediuParaSair({ type: "text", text: "stop the leak in my kitchen please" }), null);
  assert.equal(pediuParaSair({ type: "image" }), null);
});

test("tira da lista, passa para a equipe e resolve o ticket", async () => {
  const feito: string[] = [];
  const r = await sairDasPromocoes(
    { conversationId: "c1", telefone: "+447700900000", frase: "Stop promotions" },
    {
      tirarDaLista: async (t) => void feito.push(`lista:${t}`),
      passarParaEquipe: async () => feito.push("passou"),
      marcarEstadoEquipe: async () => void feito.push("estado"),
      resolverTicketDaConversa: async (_t, nota) => (feito.push(`ticket:${nota.includes('"Stop promotions"')}`), "conversa #1 solved"),
    },
  );
  assert.deepEqual(feito, ["lista:+447700900000", "passou", "estado", "ticket:true"]);
  assert.match(r, /fora das campanhas · conversa #1 solved/);
});

test("falha na lista não impede resolver o ticket", async () => {
  const r = await sairDasPromocoes(
    { conversationId: "c1", telefone: "+447700900000", frase: "STOP" },
    {
      tirarDaLista: async () => { throw new Error("banco fora"); },
      passarParaEquipe: async () => null,
      marcarEstadoEquipe: async () => {},
      resolverTicketDaConversa: async () => "conversa #2 solved",
    },
  );
  assert.match(r, /lista: banco fora · conversa #2 solved/);
});

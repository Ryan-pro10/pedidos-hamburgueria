"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { supabase, supabaseConfigurado } from "../lib/supabaseClient";

// Adicionais de exemplo. Depois o dono pode cadastrar os reais.
const ADICIONAIS = [
  { nome: "Cheddar extra", preco: 5 },
  { nome: "Bacon crocante", preco: 7 },
  { nome: "Ovo", preco: 4 },
  { nome: "Molho da casa extra", preco: 3 },
];

const moeda = (v) =>
  Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function Home() {
  // A tela pode vir na URL: ?tela=cozinha | balcao | dono | cliente
  const [tela, setTela] = useState("cliente");
  const [produtos, setProdutos] = useState([]);
  const [pedidos, setPedidos] = useState([]);
  const [categoria, setCategoria] = useState("Todos");
  const [selecionado, setSelecionado] = useState(null);
  const [adicionais, setAdicionais] = useState([]);
  const [obsItem, setObsItem] = useState("");
  const [qtd, setQtd] = useState(1);
  const [carrinho, setCarrinho] = useState([]);
  const [nome, setNome] = useState("");
  const [mesa, setMesa] = useState("");
  const [pagamento, setPagamento] = useState("pix");
  const [qrPix, setQrPix] = useState("");
  const [mostrarPix, setMostrarPix] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [modoTv, setModoTv] = useState(false);
  const [somLigado, setSomLigado] = useState(false);
  const [carregandoProdutos, setCarregandoProdutos] = useState(true);
  const [erroProdutos, setErroProdutos] = useState("");
  const idsConhecidos = useRef(new Set());

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tela");
    if (["cliente", "cozinha", "balcao", "dono"].includes(t)) setTela(t);
  }, []);

  const carregar = useCallback(async () => {
    if (!supabase) return;
    const { data: prods, error: erroProds } = await supabase
      .from("produtos")
      .select("*")
      .order("categoria")
      .order("nome");
    if (erroProds) {
      setErroProdutos(erroProds.message);
    } else {
      setErroProdutos("");
      if (prods) setProdutos(prods);
    }
    setCarregandoProdutos(false);

    const { data: peds } = await supabase
      .from("pedidos")
      .select("*, itens_pedido(*)")
      .order("criado_em", { ascending: false })
      .limit(60);
    if (peds) {
      // Alerta sonoro na cozinha quando chega pedido novo de verdade.
      const novos = peds.filter(
        (p) => p.status === "novo" && !idsConhecidos.current.has(p.id)
      );
      if (idsConhecidos.current.size > 0 && novos.length > 0 && somLigado) apitar();
      peds.forEach((p) => idsConhecidos.current.add(p.id));
      setPedidos(peds);
    }
  }, [somLigado]);

  useEffect(() => {
    carregar();
    if (!supabase) return;
    // Realtime: qualquer mudança no banco recarrega as telas abertas.
    const canal = supabase
      .channel("pedidos-hamburgueria")
      .on("postgres_changes", { event: "*", schema: "public", table: "pedidos" }, carregar)
      .on("postgres_changes", { event: "*", schema: "public", table: "itens_pedido" }, carregar)
      .on("postgres_changes", { event: "*", schema: "public", table: "produtos" }, carregar)
      .subscribe();
    return () => supabase.removeChannel(canal);
  }, [carregar]);

  function apitar() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      osc.frequency.value = 880;
      osc.connect(ctx.destination);
      osc.start();
      setTimeout(() => osc.stop(), 450);
    } catch {}
  }

  const categorias = useMemo(
    () => ["Todos", ...new Set(produtos.filter((p) => p.ativo).map((p) => p.categoria))],
    [produtos]
  );
  const produtosVisiveis = produtos.filter(
    (p) => p.ativo && (categoria === "Todos" || p.categoria === categoria)
  );
  const totalCarrinho = carrinho.reduce((s, i) => s + i.precoUnitario * i.quantidade, 0);

  function abrirProduto(produto) {
    setSelecionado(produto);
    setAdicionais([]);
    setObsItem("");
    setQtd(1);
  }

  function adicionarAoCarrinho() {
    const extras = ADICIONAIS.filter((a) => adicionais.includes(a.nome));
    const precoUnitario =
      Number(selecionado.preco) + extras.reduce((s, a) => s + a.preco, 0);
    setCarrinho((c) => [
      ...c,
      {
        produtoId: selecionado.id,
        nome: selecionado.nome,
        quantidade: qtd,
        precoUnitario,
        adicionais: extras,
        observacao: obsItem.trim(),
      },
    ]);
    setSelecionado(null);
  }

  async function prepararPagamento() {
    if (!nome.trim() || carrinho.length === 0) {
      setMensagem("Coloca seu nome e pelo menos um item no carrinho.");
      return;
    }
    if (pagamento === "pix") {
      // QR demonstrativo. Pix real depende da conta Pix da loja e de integração.
      const payloadDemo = `PIX DEMONSTRATIVO - Pedidos Hamburgueria - ${nome} - Mesa ${mesa || "-"} - Total ${moeda(totalCarrinho)}`;
      setQrPix(await QRCode.toDataURL(payloadDemo, { width: 280 }));
      setMostrarPix(true);
    } else {
      enviarPedido();
    }
  }

  async function enviarPedido() {
    setEnviando(true);
    setMensagem("");
    const { data: pedido, error } = await supabase
      .from("pedidos")
      .insert({
        cliente_nome: nome.trim(),
        mesa: mesa.trim() || null,
        status: "novo",
        forma_pagamento: pagamento,
        pagamento_status: pagamento === "pix" ? "pago" : "pendente",
        total: totalCarrinho,
      })
      .select()
      .single();

    if (error) {
      setMensagem("Erro ao enviar pedido: " + error.message);
      setEnviando(false);
      return;
    }

    const itens = carrinho.map((i) => ({
      pedido_id: pedido.id,
      produto_id: i.produtoId,
      nome_produto: i.nome,
      quantidade: i.quantidade,
      preco_unitario: i.precoUnitario,
      adicionais: i.adicionais,
      observacao: i.observacao || null,
    }));
    const { error: erroItens } = await supabase.from("itens_pedido").insert(itens);
    if (erroItens) {
      setMensagem("Pedido criado, mas erro nos itens: " + erroItens.message);
    } else {
      setMensagem(`Pedido #${pedido.numero} enviado pra cozinha! 🍔`);
      setCarrinho([]);
      setMostrarPix(false);
      carregar();
    }
    setEnviando(false);
  }

  async function mudarStatus(pedido, status) {
    await supabase
      .from("pedidos")
      .update({ status, atualizado_em: new Date().toISOString() })
      .eq("id", pedido.id);
    carregar();
  }

  async function alternarProduto(produto) {
    await supabase.from("produtos").update({ ativo: !produto.ativo }).eq("id", produto.id);
    carregar();
  }

  const pedidosPorStatus = (status) => pedidos.filter((p) => p.status === status);
  const entregues = pedidosPorStatus("entregue").slice(0, 8);
  const vendasHoje = pedidos
    .filter((p) => p.status !== "cancelado")
    .reduce((s, p) => s + Number(p.total || 0), 0);

  function CartaoPedido({ pedido, acoes }) {
    return (
      <div className={`card pedido ${pedido.status === "novo" ? "novo" : ""}`}>
        <div className="linha">
          <h3>#{pedido.numero} — {pedido.cliente_nome}</h3>
          <span className={`selo ${pedido.forma_pagamento === "caixa" ? "caixa" : ""}`}>
            {pedido.forma_pagamento === "pix" ? "Pix pago" : "Pagar no caixa"}
          </span>
        </div>
        <p>Mesa: <strong>{pedido.mesa || "-"}</strong> · Total: <strong>{moeda(pedido.total)}</strong></p>
        <ul>
          {(pedido.itens_pedido || []).map((item) => (
            <li key={item.id}>
              {item.quantidade}x {item.nome_produto}
              {item.adicionais?.length > 0 &&
                ` (+ ${item.adicionais.map((a) => a.nome).join(", ")})`}
              {item.observacao && <div className="obs">⚠ {item.observacao}</div>}
            </li>
          ))}
        </ul>
        {acoes}
      </div>
    );
  }

  if (!supabaseConfigurado) {
    return (
      <main className="wrap">
        <h1>🍔 Pedidos Hamburgueria</h1>
        <div className="aviso">
          Falta ligar o Supabase. Copie <code>.env.example</code> para <code>.env.local</code>,
          preencha a Project URL e a chave publishable/anon, e reinicie o projeto.
          Nunca coloque a service_role/secret key nem a senha do banco aqui.
        </div>
      </main>
    );
  }

  return (
    <main className={modoTv && tela === "cozinha" ? "tv" : ""}>
      <header className="topo">
        <strong>🍔 Pedidos Hamburgueria</strong>
        {/* Cliente só vê o cardápio. Cozinha, Balcão e Dono são telas da equipe,
            acessadas pelo link com ?tela= e sem aparecer pro cliente. */}
        {tela !== "cliente" && (
          <nav className="abas">
            {[
              ["cozinha", "TV da Cozinha"],
              ["balcao", "Balcão"],
              ["dono", "Dono"],
            ].map(([id, rotulo]) => (
              <button key={id} className={tela === id ? "ativa" : "sec"} onClick={() => setTela(id)}>
                {rotulo}
              </button>
            ))}
          </nav>
        )}
      </header>

      <div className="wrap">
        {mensagem && <p className="aviso">{mensagem}</p>}

        {tela === "cliente" && (
          <>
            <h1>Cardápio</h1>
            {carregandoProdutos && <p>Carregando cardápio...</p>}
            {!carregandoProdutos && erroProdutos && (
              <p className="aviso">
                Não consegui carregar o cardápio do Supabase: {erroProdutos}. Confira a
                Project URL e a chave publishable/anon nas variáveis de ambiente.
              </p>
            )}
            {!carregandoProdutos && !erroProdutos && produtosVisiveis.length === 0 && (
              <p className="aviso">
                Nenhum produto ativo encontrado no Supabase. Confira a tabela produtos
                e se os itens estão com ativo = true.
              </p>
            )}
            <div className="abas" style={{ marginBottom: 14 }}>
              {categorias.map((c) => (
                <button key={c} className={categoria === c ? "ativa" : "sec"} onClick={() => setCategoria(c)}>
                  {c}
                </button>
              ))}
            </div>
            <div className="grid">
              {produtosVisiveis.map((p) => (
                <div className="card" key={p.id} onClick={() => abrirProduto(p)}>
                  <div className="cat">{p.categoria}</div>
                  <h3>{p.nome}</h3>
                  <p>{p.descricao}</p>
                  <div className="preco">{moeda(p.preco)}</div>
                </div>
              ))}
            </div>

            <section className="card" style={{ marginTop: 22 }}>
              <h2>Seu pedido</h2>
              {carrinho.length === 0 && <p>Toque num lanche pra adicionar.</p>}
              {carrinho.map((i, idx) => (
                <div className="linha" key={idx}>
                  <span>{i.quantidade}x {i.nome} {i.observacao && `(${i.observacao})`}</span>
                  <strong>{moeda(i.precoUnitario * i.quantidade)}</strong>
                </div>
              ))}
              <h3>Total: {moeda(totalCarrinho)}</h3>
              <label>Seu nome</label>
              <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Ryan" />
              <label>Número da mesa</label>
              <input value={mesa} onChange={(e) => setMesa(e.target.value)} placeholder="Ex.: 5" />
              <label>Pagamento</label>
              <select value={pagamento} onChange={(e) => setPagamento(e.target.value)}>
                <option value="pix">Pix</option>
                <option value="caixa">Pagar no caixa</option>
              </select>
              {!mostrarPix ? (
                <button className="grande" disabled={enviando} onClick={prepararPagamento}>
                  {pagamento === "pix" ? "Gerar QR Code Pix" : "Confirmar pedido"}
                </button>
              ) : (
                <div style={{ textAlign: "center" }}>
                  <p>QR Code demonstrativo de {moeda(totalCarrinho)}</p>
                  {qrPix && <img src={qrPix} alt="QR Code Pix demonstrativo" width="240" />}
                  <button className="grande" disabled={enviando} onClick={enviarPedido}>
                    Já paguei — enviar pra cozinha
                  </button>
                </div>
              )}
            </section>
          </>
        )}

        {tela === "cozinha" && (
          <>
            <div className="linha">
              <h1>TV da Cozinha</h1>
              <div className="abas">
                <button className="sec" onClick={() => { setSomLigado(true); apitar(); }}>
                  {somLigado ? "Som ligado 🔊" : "Ativar som"}
                </button>
                <button className="sec" onClick={() => setModoTv(!modoTv)}>Modo TV</button>
              </div>
            </div>
            <div className="colunas">
              {[
                ["novo", "🆕 Novos", "em_preparo", "Começar preparo"],
                ["em_preparo", "👨‍🍳 Em preparo", "pronto", "Pronto!"],
                ["pronto", "✅ Prontos", "entregue", "Entregar"],
              ].map(([status, titulo, proximo, rotulo]) => (
                <section key={status}>
                  <h2>{titulo}</h2>
                  {pedidosPorStatus(status).map((p) => (
                    <CartaoPedido
                      key={p.id}
                      pedido={p}
                      acoes={<button className="grande" onClick={() => mudarStatus(p, proximo)}>{rotulo}</button>}
                    />
                  ))}
                </section>
              ))}
            </div>
          </>
        )}

        {tela === "balcao" && (
          <>
            <h1>Balcão</h1>
            <div className="grid">
              {pedidos.filter((p) => ["novo", "em_preparo", "pronto"].includes(p.status)).map((p) => (
                <CartaoPedido
                  key={p.id}
                  pedido={p}
                  acoes={
                    p.status === "pronto" ? (
                      <button className="grande" onClick={() => mudarStatus(p, "entregue")}>
                        Chamar e entregar
                      </button>
                    ) : (
                      <button className="grande" onClick={() => mudarStatus(p, "pronto")}>
                        Pronto!
                      </button>
                    )
                  }
                />
              ))}
            </div>
            <h2>Últimos entregues</h2>
            {entregues.map((p) => (
              <p key={p.id}>✅ #{p.numero} — {p.cliente_nome} · Mesa {p.mesa || "-"}</p>
            ))}
          </>
        )}

        {tela === "dono" && (
          <>
            <h1>Painel do dono</h1>
            <div className="grid">
              <div className="card"><h3>Pedidos</h3><div className="preco">{pedidos.length}</div></div>
              <div className="card"><h3>Vendas (lista atual)</h3><div className="preco">{moeda(vendasHoje)}</div></div>
              <div className="card"><h3>Novos agora</h3><div className="preco">{pedidosPorStatus("novo").length}</div></div>
            </div>
            <h2>Produtos</h2>
            <div className="grid">
              {produtos.map((p) => (
                <div className="card" key={p.id}>
                  <div className="cat">{p.categoria}</div>
                  <h3>{p.nome}</h3>
                  <div className="preco">{moeda(p.preco)}</div>
                  <button className="sec" onClick={() => alternarProduto(p)}>
                    {p.ativo ? "Pausar item" : "Ativar item"}
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {selecionado && (
        <div className="modalFundo" onClick={() => setSelecionado(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="cat">{selecionado.categoria}</div>
            <h2>{selecionado.nome}</h2>
            <p>{selecionado.descricao}</p>
            <div className="preco">{moeda(selecionado.preco)}</div>
            <h3>Adicionais</h3>
            {ADICIONAIS.map((a) => (
              <label className="check" key={a.nome}>
                <input
                  type="checkbox"
                  checked={adicionais.includes(a.nome)}
                  onChange={(e) =>
                    setAdicionais((atual) =>
                      e.target.checked ? [...atual, a.nome] : atual.filter((n) => n !== a.nome)
                    )
                  }
                />
                {a.nome} (+ {moeda(a.preco)})
              </label>
            ))}
            <label>Observação</label>
            <input value={obsItem} onChange={(e) => setObsItem(e.target.value)} placeholder="Ex.: sem cebola" />
            <label>Quantidade</label>
            <input type="number" min="1" value={qtd} onChange={(e) => setQtd(Math.max(1, Number(e.target.value) || 1))} />
            <button className="grande" onClick={adicionarAoCarrinho}>Adicionar ao pedido</button>
          </div>
        </div>
      )}
    </main>
  );
}

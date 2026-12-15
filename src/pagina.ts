// pagina.ts — UI-objeto do ARA 601: dois armários de arquivo de aço
// frente a frente, gavetas com puxador e porta-etiqueta de latão,
// fichas espelhadas alinhadas por caminho e um corredor central onde
// cada ficha ganha sua seta de destino. HTML/CSS/JS inline, sem CDN.

import type { Demo } from "./demo.ts";

export function paginaHtml(demo: Demo): string {
  const dados = JSON.stringify({
    a: demo.a,
    b: demo.b,
    base: demo.base,
    plano: demo.plano,
  }).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ARA 601 · Sincronizador de Arquivos</title>
<style>
  * { box-sizing: border-box; }
  body { margin:0; font-family: Georgia, "Times New Roman", serif;
    background: repeating-linear-gradient(90deg,#3a3630 0 90px,#37332d 90px 180px);
    color:#2b2b26; padding:26px 14px 44px; }
  .sala { max-width:1060px; margin:0 auto; }
  .placa { text-align:center; color:#e8dfc8; margin-bottom:6px; }
  .placa h1 { margin:0; font-size:30px; letter-spacing:.04em; font-weight:normal; }
  .placa p { margin:4px 0 0; font-style:italic; color:#c9bfa4; font-size:15px; }
  .controles { display:flex; gap:10px; justify-content:center; align-items:center;
    flex-wrap:wrap; margin:16px 0 18px; color:#e8dfc8; font-size:14px; }
  .controles select, .controles button { font-family:inherit; font-size:14px;
    padding:6px 12px; border-radius:3px; border:1px solid #8a7a4e;
    background:#f4efe4; color:#2b2b26; cursor:pointer; }
  .controles button { background:#b08d3e; color:#fff8e6; border-color:#8a6d2c; }
  .resumo { text-align:center; font-family:ui-monospace, Menlo, monospace;
    font-size:13px; color:#d8cdaa; margin-bottom:14px; }
  .armarios { display:grid; grid-template-columns:1fr 148px 1fr; gap:0;
    align-items:start; }
  .armario { border-radius:8px 8px 4px 4px; padding:14px 14px 18px;
    box-shadow: inset 0 0 0 3px rgba(0,0,0,.25), 0 14px 30px rgba(0,0,0,.45); }
  .armario.a { background:linear-gradient(180deg,#6d7a68,#57634f); }
  .armario.b { background:linear-gradient(180deg,#5d6d7d,#47586a); }
  .armario h2 { margin:2px 0 2px; text-align:center; color:#f0ead6;
    font-size:17px; font-weight:normal; letter-spacing:.06em; }
  .armario .sub { text-align:center; color:#d5cdb2; font-size:12.5px;
    font-style:italic; margin-bottom:12px; }
  .gaveta { background:linear-gradient(180deg,rgba(255,255,255,.14),rgba(0,0,0,.12));
    border:2px solid rgba(0,0,0,.35); border-radius:5px; padding:8px 10px 10px;
    margin-bottom:10px; }
  .gaveta .puxador { width:74px; height:9px; margin:0 auto 8px; border-radius:5px;
    background:linear-gradient(180deg,#d9c07a,#9a7b34);
    box-shadow:0 2px 3px rgba(0,0,0,.4); }
  .gaveta .etiqueta { width:max-content; max-width:100%; margin:0 auto 8px;
    background:#efe6cc; border:1px solid #9a7b34; border-radius:2px;
    padding:1px 14px; font-family:ui-monospace, Menlo, monospace; font-size:11.5px;
    letter-spacing:.08em; }
  .ficha { background:#fbf7ea; border:1px solid #cbbf9c; border-left:5px solid #b08d3e;
    border-radius:2px; padding:5px 9px; margin:5px 0; cursor:pointer;
    font-family:ui-monospace, Menlo, monospace; font-size:12.5px;
    display:flex; justify-content:space-between; gap:8px; min-height:30px;
    align-items:center; }
  .ficha small { color:#7a7260; white-space:nowrap; }
  .ficha.vazia { background:transparent; border:1px dashed rgba(240,234,214,.45);
    color:rgba(240,234,214,.65); cursor:default; font-style:italic; }
  .ficha.sel { outline:2px solid #a31621; outline-offset:1px; }
  .corredor { padding-top:64px; }
  .seta { height:30px; margin:5px 4px; display:flex; align-items:center;
    justify-content:center; font-family:ui-monospace, Menlo, monospace;
    font-size:11px; text-align:center; border-radius:14px; padding:0 6px;
    color:#fff8e6; background:#6b6552; }
  .seta.igual { background:#7d8b74; }
  .seta.copiar-a-para-b, .seta.atualizar-b { background:#2e6f8e; }
  .seta.copiar-b-para-a, .seta.atualizar-a { background:#b07d2b; }
  .seta.excluir-a, .seta.excluir-b { background:#9c4a3c; }
  .seta.conflito { background:#a31621; }
  .detalhe { max-width:1060px; margin:16px auto 0; background:#fbf7ea;
    border:1px solid #cbbf9c; border-top:6px solid #b08d3e; border-radius:3px;
    padding:12px 18px; font-size:14.5px; min-height:52px; }
  .rodape { text-align:center; color:#a99e80; font-size:13px; margin-top:18px;
    font-style:italic; }
  @media (max-width:760px){ .armarios{grid-template-columns:1fr 92px 1fr;}
    .ficha{font-size:11px;} .seta{font-size:9.5px;} }
</style>
</head>
<body>
<div class="sala">
  <div class="placa">
    <h1>ARA 601 · Sincronizador de Arquivos</h1>
    <p>dois armários de arquivo frente a frente, fichas espelhadas — nada sai desta máquina</p>
  </div>
  <div class="controles">
    <label>Estratégia
      <select id="estrategia">
        <option value="manual" selected>manual (conflitos só listados)</option>
        <option value="espelho">espelho (A vence)</option>
        <option value="mais-novo">mais-novo (mtime vence)</option>
      </select>
    </label>
    <button id="recalcular" type="button">recalcular plano</button>
    <span>com base de três vias da demonstração</span>
  </div>
  <div class="resumo" id="resumo"></div>
  <div class="armarios">
    <section class="armario a" aria-label="armário A">
      <h2>ARMÁRIO A</h2><div class="sub" id="sub-a"></div>
      <div class="gaveta"><div class="puxador"></div>
        <div class="etiqueta">FICHAS · A</div><div id="fichas-a"></div></div>
    </section>
    <div class="corredor" id="corredor" aria-label="plano entre os armários"></div>
    <section class="armario b" aria-label="armário B">
      <h2>ARMÁRIO B</h2><div class="sub" id="sub-b"></div>
      <div class="gaveta"><div class="puxador"></div>
        <div class="etiqueta">FICHAS · B</div><div id="fichas-b"></div></div>
    </section>
  </div>
  <div class="detalhe" id="detalhe">Clique numa ficha para ver o destino dela no plano.
    Pastas de nuvem só entram se já estiverem montadas localmente por você — o 601
    nunca pede nem grava credenciais e não finge conexão viva.</div>
  <p class="rodape">demonstração offline com manifestos de exemplo locais · aplicar de
    verdade é só pela CLI, entre pastas locais, com --aplicar</p>
</div>
<script>
var DADOS = ${dados};
var ROTULOS = { "igual":"= igual", "copiar-a-para-b":"copiar →",
  "copiar-b-para-a":"← copiar", "atualizar-b":"atualizar →",
  "atualizar-a":"← atualizar", "excluir-a":"✕ excluir A",
  "excluir-b":"excluir B ✕", "conflito":"⚠ conflito" };
function mapa(m){ var r={}; m.arquivos.forEach(function(e){ r[e.caminho]=e; }); return r; }
function desenhar(plano){
  var ma=mapa(DADOS.a), mb=mapa(DADOS.b);
  var fa=document.getElementById("fichas-a"), fb=document.getElementById("fichas-b"),
      cor=document.getElementById("corredor");
  fa.innerHTML=""; fb.innerHTML=""; cor.innerHTML="";
  document.getElementById("sub-a").textContent=DADOS.a.rotulo;
  document.getElementById("sub-b").textContent=DADOS.b.rotulo;
  plano.acoes.forEach(function(acao){
    [["a",ma,fa],["b",mb,fb]].forEach(function(par){
      var e=par[1][acao.caminho], div=document.createElement("div");
      if(e){ div.className="ficha"; div.dataset.caminho=acao.caminho;
        div.innerHTML="<span></span><small>"+e.tamanho+" B</small>";
        div.firstChild.textContent=acao.caminho;
        div.onclick=function(){ selecionar(acao); };
      } else { div.className="ficha vazia"; div.textContent="— sem ficha —"; }
      par[2].appendChild(div);
    });
    var s=document.createElement("div");
    s.className="seta "+acao.tipo; s.textContent=ROTULOS[acao.tipo]||acao.tipo;
    s.title=acao.caminho+" — "+acao.motivo; cor.appendChild(s);
  });
  var e=plano.estatisticas;
  document.getElementById("resumo").textContent =
    e.caminhos+" caminhos · "+e.iguais+" iguais · "+e.acoes+" ações · "+
    e.conflitos+" conflitos · "+e.bytesACopiar+" bytes a copiar · estratégia "+plano.estrategia;
}
function selecionar(acao){
  document.querySelectorAll(".ficha.sel").forEach(function(f){ f.classList.remove("sel"); });
  document.querySelectorAll(".ficha").forEach(function(f){
    if(f.dataset.caminho===acao.caminho) f.classList.add("sel"); });
  document.getElementById("detalhe").textContent =
    acao.caminho+" — "+(ROTULOS[acao.tipo]||acao.tipo)+": "+acao.motivo+
    " (A: "+(acao.tamanhoA===null?"ausente":acao.tamanhoA+" B")+
    " · B: "+(acao.tamanhoB===null?"ausente":acao.tamanhoB+" B")+")";
}
document.getElementById("recalcular").onclick=function(){
  var estrategia=document.getElementById("estrategia").value;
  fetch("/api/comparar",{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({a:DADOS.a,b:DADOS.b,base:DADOS.base,estrategia:estrategia})})
    .then(function(r){ return r.json(); })
    .then(function(d){ if(d.ok){ desenhar(d.plano); } })
    .catch(function(){ document.getElementById("detalhe").textContent=
      "A API local não respondeu; o plano da demonstração segue na tela."; });
};
desenhar(DADOS.plano);
</script>
</body>
</html>
`;
}

// =============================================================
// telas/acoes-os.js: o que o líder faz com uma OS ou uma solicitação (Minhas OS, detalhe e sino)
// =============================================================
// Corrigir a rejeitada, cancelar a rejeitada, "Entendi" na cancelada pelo controle, baixar o PDF
// e o texto do WhatsApp. As mesmas regras e os mesmos pedidos do app de hoje.
import { criar, por, recado } from '../util.js';
import { icone } from '../icones.js';
import { abrirJanela, confirmar } from '../janela.js';
import { sessaoAtual } from '../sessao.js';
import * as dados from '../dados.js';
import * as servidor from '../servidor.js';
import { REJEITADA, CANCELADA_LIDER } from '../regras.js';
import * as abertura from '../abertura.js';
import * as apontamento from '../apontamento.js';
import { montarTextoWhatsApp } from './comprovante.js';

// Mudou alguma OS: as telas abertas (Minhas OS, detalhe, sino, Início) redesenham
const avisarQueMudou = () => window.dispatchEvent(new CustomEvent('os-atualizadas'));

// O botão tocado fica girando enquanto espera
function girando(botao, sim) {
    if (!botao) return;
    botao.disabled = sim;
    if (sim) {
        botao.setAttribute('aria-busy', 'true');
        const roda = icone('carregando', 'p');
        roda.classList.add('girando', 'roda-do-botao');
        botao.prepend(roda);
    } else {
        botao.removeAttribute('aria-busy');
        const roda = botao.querySelector('.roda-do-botao');
        if (roda) roda.remove();
    }
}

// Erro de conexão vira um texto que o líder entende
function textoDoErro(erro) {
    if (erro instanceof TypeError || (erro && (erro.name === 'TimeoutError' || erro.name === 'AbortError'))) {
        return 'Não consegui falar com o servidor. Confira a internet e tente de novo.';
    }
    return (erro && erro.message) || 'Erro sem explicação.';
}

function avisar(titulo, texto) {
    const ok = criar('button', 'botao verde', 'Entendi');
    ok.type = 'button';
    const janela = abrirJanela({ titulo, conteudo: [criar('p', 'erro', texto), ok] });
    ok.addEventListener('click', () => janela.fechar());
}

// ---------- Corrigir a rejeitada ----------
// Abertura: abre os passos do Abrir OS já preenchidos. Apontamento (ou encerramento): abre o Apontar preenchido.
// Vai de novo com o mesmo código (editar_rejeitada), igual ao app de hoje.
export async function corrigir(registro, botao = null) {
    const sessao = sessaoAtual();
    if (!sessao || (botao && botao.disabled)) return;
    // A lista nova está chegando: espera (pode ser que o controle já tenha mexido nela)
    const busca = dados.buscaDeOSEmAndamento(sessao.cracha);
    if (busca) {
        girando(botao, true);
        try { await busca; } catch (erro) { /* não deu: fica a lista guardada no celular */ }
        girando(botao, false);
        if (botao && !botao.isConnected) return;   // o líder já foi para outra tela
    }
    const lista = dados.minhasOS(sessao.cracha);
    const atual = lista.find(r => r.codigoTemp === registro.codigoTemp);
    if (!atual || atual.status_aprovacao !== REJEITADA) {
        recado('Esta solicitação não está mais rejeitada.');
        avisarQueMudou();
        return;
    }
    if (!dados.temListas()) {
        recado('As listas do app ainda não estão neste celular. Conecte à internet e toque em Atualizar, no topo da Início.');
        return;
    }
    if (atual.tipo_registro === 'LANCAMENTO') {
        abertura.comecarCorrecao(atual);
        location.hash = '#abrir/onde';
        return;
    }
    const mae = lista.find(r => r.codigoTemp === atual.os_origem && r.tipo_registro === 'LANCAMENTO');
    if (!mae) {
        recado('Não achei neste celular a OS deste apontamento. Toque em Atualizar, no topo da Início, e tente de novo.');
        return;
    }
    apontamento.comecarCorrecao({ registro: atual, abertura: mae, lista });
    location.hash = '#apontar';
}

// ---------- Cancelar a rejeitada (o líder desiste de corrigir) ----------
// No servidor ela vira "Cancelado pelo líder" e sai da lista. depois: o que fazer quando der certo.
export async function cancelar(registro, { depois = null } = {}) {
    const sessao = sessaoAtual();
    if (!sessao) return;
    if (!navigator.onLine) { recado('Precisa de internet para cancelar.'); return; }
    const sim = await confirmar({
        titulo: 'Cancelar esta solicitação?',
        texto: 'Ela sai da sua lista e não dá mais para corrigir.',
        sim: 'Sim, cancelar',
        nao: 'Voltar',
        perigo: true
    });
    if (!sim) return;
    recado('Cancelando...', 45);
    try {
        const res = await servidor.cancelarSolicitacao({ codigoTemp: registro.codigoTemp, cracha: sessao.cracha, nome: sessao.nome });
        if (!res || !res.success) throw new Error((res && res.error) || 'O servidor não conseguiu cancelar.');
        dados.mudarStatusGuardado(sessao.cracha, registro.codigoTemp, CANCELADA_LIDER);   // muda na hora, sem esperar a próxima busca
        recado('Solicitação cancelada.');
        avisarQueMudou();
        if (depois) depois();
    } catch (erro) {
        document.getElementById('recado').hidden = true;
        avisar('Não deu para cancelar', textoDoErro(erro));
        dados.atualizarMinhasOS(sessao.cracha).then(avisarQueMudou, () => { });   // a lista pode estar velha: busca de novo
    }
}

// ---------- "Entendi" na cancelada pelo controle ----------
// Fica guardado no celular (canceladas_vistas_<crachá>, igual ao app de hoje) e ela sai da lista
export function entendi(registro) {
    const sessao = sessaoAtual();
    if (!sessao) return;
    dados.marcarCanceladaVista(sessao.cracha, registro.codigoTemp);
    avisarQueMudou();
}

// ---------- PDF da OS ----------
export async function baixarPDF(codigoTemp, botao = null) {
    if (botao && botao.disabled) return;
    if (!navigator.onLine) { recado('Precisa de internet para baixar o PDF.'); return; }
    girando(botao, true);
    try {
        const { nome, base64 } = await servidor.buscarPDF(codigoTemp);
        if (!base64) throw new Error('O PDF veio vazio. Tente de novo.');
        salvarPDF(base64, nome);
        recado('PDF baixado.');
    } catch (erro) {
        recado(textoDoErro(erro));
    } finally {
        girando(botao, false);
    }
}

// O texto base64 que veio do servidor vira arquivo e baixa no aparelho (igual ao app de hoje).
// Também baixa os relatórios (telas/relatorios.js).
export function salvarPDF(base64, nome) {
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const link = criar('a');
    link.href = url;
    link.download = nome;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ---------- WhatsApp ----------
// O mesmo texto do comprovante. O apontamento ainda sem número usa o número da OS (mae).
export function linkDoWhatsApp(registro, mae = null) {
    const sessao = sessaoAtual();
    const p = { ...registro, codigoOS: registro.codigoOS || (mae && mae.codigoOS) || '' };
    const texto = montarTextoWhatsApp(p, registro.codigoTemp, sessao ? sessao.nomeCurto : '');
    return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}

// O botão do WhatsApp (um link: o celular abre o WhatsApp direto)
export function botaoWhatsApp(registro, mae = null, classe = 'botao claro') {
    const link = criar('a', classe);
    link.href = linkDoWhatsApp(registro, mae);
    link.target = '_blank';
    link.rel = 'noopener';
    por(link, icone('mensagem'), 'WhatsApp');
    link.setAttribute('aria-label', 'Compartilhar no WhatsApp');
    return link;
}
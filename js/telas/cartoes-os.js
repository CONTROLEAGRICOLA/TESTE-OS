// =============================================================
// telas/cartoes-os.js: os cartões das OS (a aba Minhas OS e a tela do sino usam os mesmos)
// =============================================================
// Tocar no cartão abre o detalhe (#os/<código>). Os botões do cartão (Apontar, Corrigir, Cancelar,
// Entendi) fazem a ação direto, sem abrir o detalhe.
import { criar, por, ha, quandoFoi } from '../util.js';
import { icone } from '../icones.js';
import { REJEITADA, CANCELADA_CONTROLE, NAO_SINCRONIZADA, LANCADA, NOMES_DOS_TIPOS, cancelada, numeroDe, talhoesEmTexto, dataDe } from '../regras.js';
import { apontarNaOS, barraDaOS } from './apontar.js';
import { corrigir, cancelar, entendi } from './acoes-os.js';

const FOLGA = 0.001;

// O endereço do detalhe de uma OS (ou de um apontamento)
export const linkDaOS = codigoTemp => '#os/' + encodeURIComponent(codigoTemp);

// "22/12" (o dia em que a solicitação chegou, ou foi feita no celular)
function diaDe(r) {
    const m = String(dataDe(r)).match(/(\d{2})\/(\d{2})/);
    return m ? `${m[1]}/${m[2]}` : '';
}

// O que é, para o título do cartão: "Abertura de 22/12" (rejeitada ou cancelada), "Abertura · aguardando nº da OS",
// "Apontamento · OS 11376" ou "Encerramento · OS 11376"
export function etiquetaDe(r, mae = null) {
    if (r.tipo_registro === 'LANCAMENTO') {
        if (r.status_aprovacao === REJEITADA || cancelada(r)) return diaDe(r) ? `Abertura de ${diaDe(r)}` : 'Abertura';
        return numeroDe(r) ? `Abertura · ${numeroDe(r)}` : 'Abertura · aguardando nº da OS';
    }
    const numero = numeroDe(r, mae);
    return `${NOMES_DOS_TIPOS[r.tipo_registro] || 'Apontamento'}${numero ? ' · ' + numero : ''}`;
}

// O selo do status. Abertura no feminino ("Rejeitada"), apontamento e encerramento no masculino ("Rejeitado")
export function seloDe(r) {
    const fim = r.tipo_registro === 'LANCAMENTO' ? 'a' : 'o';
    const status = r.status_aprovacao;
    if (status === LANCADA) return criar('span', 'selo verde', `Lançad${fim}`);
    if (status === REJEITADA) return criar('span', 'selo vermelho', `Rejeitad${fim}`);
    if (status === NAO_SINCRONIZADA) return criar('span', 'selo cinza', `Não enviad${fim}`);
    if (cancelada(r)) return criar('span', 'selo cinza', `Cancelad${fim}`);
    return criar('span', 'selo ambar', 'Em análise');
}

// A parte do cartão que abre o detalhe
function linkDoCartao(codigoTemp, rotulo) {
    const link = criar('a', 'cartao-minha-abrir');
    link.href = linkDaOS(codigoTemp);
    link.dataset.os = codigoTemp;
    if (rotulo) link.setAttribute('aria-label', rotulo);
    return link;
}

function botaoPequeno(cor, nomeIcone, texto) {
    const botao = criar('button', `botao ${cor} pequeno`);
    botao.type = 'button';
    por(botao, nomeIcone ? icone(nomeIcone, 'p') : null, texto);
    return botao;
}

// ---------- OS lançada (aberta ou encerrada) ----------
// item: o que o montarOS devolve ({ abertura, apontamentos, previsto, feito, aguardando, encerrada, ... })
export function cartaoDaOS(item) {
    const a = item.abertura;
    const ja = item.feito + item.aguardando;
    const pct = item.previsto > 0 ? Math.min(100, Math.round(ja / item.previsto * 100)) : 0;
    const validos = item.apontamentos.filter(f => f.status_aprovacao !== REJEITADA);
    const encerramento = item.apontamentos.filter(f => f.tipo_registro === 'ENCERRAMENTO' && f.status_aprovacao === LANCADA).pop();
    let direita;
    if (item.encerrada) direita = ['encerrada', quandoFoi(dataDe(encerramento || a))].filter(Boolean).join(' ');
    else if (item.aguardando > FOLGA) direita = `${ha(item.aguardando)} ha em análise`;
    else if (validos.length) direita = ['último apontamento', quandoFoi(dataDe(validos[validos.length - 1]))].filter(Boolean).join(' ');
    else direita = ['aberta', quandoFoi(dataDe(a))].filter(Boolean).join(' ');

    const numero = numeroDe(a) || a.codigoTemp;
    const nome = a.descricao_fazenda || a.fa_codigo || 'Sem fazenda';
    const abrir = linkDoCartao(a.codigoTemp, `${numero}, ${nome}, ${a.operacao || 'sem operação'}: ${item.encerrada ? 'encerrada' : pct + '% apontado'}. Ver a OS`);
    por(abrir,
        por(criar('span', 'os-topo'), criar('strong', '', `${numero} · ${nome}`),
            item.encerrada ? por(criar('span', 'selo cinza'), icone('cadeado', 'p'), 'Encerrada') : criar('b', '', `${pct}%`)),
        criar('span', 'os-op', a.operacao || 'Sem operação'),
        barraDaOS(item.previsto, item.feito, item.aguardando),
        por(criar('span', 'os-numeros'), criar('span', '', `${ha(ja)} de ${ha(item.previsto)} ha`), criar('span', '', direita)));

    // Um aviso embaixo: o apontamento rejeitado (leva até ele), o encerramento esperando ou o que está no celular
    const rejeitado = item.apontamentos.find(f => f.status_aprovacao === REJEITADA);
    let aviso = null;
    if (rejeitado) {
        aviso = criar('a', 'aviso-minha perigo');
        aviso.href = linkDaOS(rejeitado.codigoTemp);
        por(aviso, icone('alerta', 'p'), `${NOMES_DOS_TIPOS[rejeitado.tipo_registro] || 'Apontamento'} rejeitado · toque para corrigir`);
    } else if (item.encerramentoPendente) {
        aviso = por(criar('p', 'aviso-minha'), icone('cronometro', 'p'), 'Encerramento enviado, esperando análise');
    } else if (item.apontamentos.some(f => f.status_aprovacao === NAO_SINCRONIZADA)) {
        aviso = por(criar('p', 'aviso-minha cinza'), icone('semInternet', 'p'), 'Apontamento guardado no celular · vai sozinho');
    }

    // Apontar direto daqui (não aparece na encerrada nem com o encerramento esperando análise)
    let apontar = null;
    if (!item.encerrada && !item.encerramentoPendente) {
        apontar = criar('button', 'botao-apontar');
        apontar.type = 'button';
        apontar.setAttribute('aria-label', `Apontar na ${numero}`);
        por(apontar, icone('cronometro', 'p'), 'Apontar');
        apontar.addEventListener('click', () => apontarNaOS(a.codigoTemp, apontar));
    }
    return por(criar('article', item.encerrada ? 'cartao cartao-minha encerrada' : 'cartao cartao-minha'), abrir, aviso, apontar);
}

// ---------- Solicitação esperando análise (ou guardada no celular) ----------
export function cartaoDaSolicitacao({ registro: r, mae }) {
    const naoEnviada = r.status_aprovacao === NAO_SINCRONIZADA;
    const abertura = r.tipo_registro === 'LANCAMENTO';
    const correcao = r.action === 'editar_rejeitada';   // a correção de uma rejeitada, ainda no celular
    const talhoes = abertura ? '' : talhoesEmTexto(r.talhoes);
    const quando = quandoFoi(dataDe(r), true);
    const verbo = naoEnviada ? (abertura ? 'guardada' : 'guardado') : (abertura ? 'enviada' : 'enviado');
    const titulo = etiquetaDe(r, mae) + (correcao ? ' · correção' : '');
    const abrir = linkDoCartao(r.codigoTemp, `${titulo}, ${r.descricao_fazenda || 'sem fazenda'}. Ver o que foi enviado`);
    por(abrir,
        por(criar('span', 'os-topo'), criar('strong', '', titulo), seloDe(r)),
        criar('span', 'os-op', [r.descricao_fazenda || r.fa_codigo || 'Sem fazenda', r.operacao].filter(Boolean).join(' · ')),
        por(criar('span', 'os-numeros'), criar('span', '', [talhoes, `${ha(r.area_total)} ha`].filter(Boolean).join(' · ')), criar('span', '', quando ? `${verbo} ${quando}` : '')));
    const aviso = naoEnviada
        ? por(criar('p', 'aviso-minha cinza'), icone('semInternet', 'p'), abertura || correcao
            ? 'Guardada no celular · vai sozinha quando a internet voltar'
            : 'Guardado no celular · vai sozinho quando a internet voltar')
        : null;
    return por(criar('article', 'cartao cartao-minha'), abrir, aviso);
}

// ---------- Rejeitada (Corrigir ou Cancelar) e cancelada pelo controle (Entendi) ----------
export function cartaoParaResolver({ registro: r, mae }) {
    const doControle = r.status_aprovacao === CANCELADA_CONTROLE;
    const titulo = etiquetaDe(r, mae);
    const abrir = linkDoCartao(r.codigoTemp, `${titulo}, ${doControle ? 'cancelada pelo controle' : 'rejeitada'}. Ver o que foi enviado`);
    por(abrir,
        por(criar('span', 'os-topo'), criar('strong', '', titulo), seloDe(r)),
        criar('span', 'os-op', [r.descricao_fazenda || r.fa_codigo || 'Sem fazenda', r.operacao, `${ha(r.area_total)} ha`].filter(Boolean).join(' · ')));
    const motivo = por(criar('p', doControle ? 'motivo-controle cinza' : 'motivo-controle'),
        criar('b', '', doControle ? 'Motivo do cancelamento' : 'Motivo do controle'),
        criar('span', '', r.justificativa_controle || 'não informado'));
    const acoes = criar('div', 'acoes-minha');
    if (doControle) {
        const ok = botaoPequeno('claro', 'certo', 'Entendi');
        ok.setAttribute('aria-label', `Entendi: ${titulo} cancelada pelo controle`);
        ok.addEventListener('click', () => entendi(r));
        acoes.append(ok);
    } else {
        const botaoCorrigir = botaoPequeno('verde', 'lapis', 'Corrigir');   // 29/12: a ação boa é verde (vermelho é problema ou perigo)
        botaoCorrigir.setAttribute('aria-label', `Corrigir: ${titulo}`);
        botaoCorrigir.addEventListener('click', () => corrigir(r, botaoCorrigir));
        const botaoCancelar = botaoPequeno('claro', '', 'Cancelar');
        botaoCancelar.setAttribute('aria-label', `Cancelar: ${titulo}`);
        botaoCancelar.addEventListener('click', () => cancelar(r));
        acoes.append(botaoCorrigir, botaoCancelar);
    }
    return por(criar('article', doControle ? 'cartao cartao-minha cancelada' : 'cartao cartao-minha rejeitada'), abrir, motivo, acoes);
}
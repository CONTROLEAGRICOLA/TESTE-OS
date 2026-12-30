// =============================================================
// telas/abrir-comum.js: as peças que as telas do Abrir OS (e do Apontar) repetem
// (o topo com os 4 passos, a caixa "da programação / fora da programação", o rodapé,
// a data de execução e o campo de área)
// =============================================================
import { criar, por, ha, voltar, frase, diaCurto } from '../util.js';
import { icone } from '../icones.js';
import { listas } from '../dados.js';
import { abrirJanela } from '../janela.js';
import { verOrdem, hojeISO, lerISO } from '../abertura.js';
import { seqNaFrase } from '../regras.js';

const PASSOS = ['Programação', 'Onde', 'Operação', 'Enviar'];

// Topo: voltar, "Abrir OS", "2 de 4" e a barrinha dos passos
export function topoDoPasso(passo, voltarPara, titulo = 'Abrir OS') {
    const botaoVoltar = criar('a', 'botao-icone voltar');
    botaoVoltar.href = voltarPara;
    botaoVoltar.setAttribute('aria-label', 'Voltar');
    botaoVoltar.append(icone('voltar'));
    botaoVoltar.addEventListener('click', evento => { evento.preventDefault(); voltar(voltarPara); });

    const barras = criar('div', 'passos');
    barras.setAttribute('aria-hidden', 'true');
    const nomes = criar('div', 'passos-nomes');
    PASSOS.forEach((nome, i) => {
        barras.append(criar('span', i < passo ? 'feito' : ''));
        nomes.append(criar('span', i === passo - 1 ? 'agora' : '', nome));
    });

    const linha = por(criar('div', 'passo-linha'), botaoVoltar, criar('h1', '', titulo), criar('span', 'passo-conta', `${passo} de ${PASSOS.length}`));
    const topo = por(criar('header', 'passo-topo'), linha, barras, nomes);
    topo.setAttribute('aria-label', `${titulo}, passo ${passo} de ${PASSOS.length}: ${PASSOS[passo - 1]}`);
    return topo;
}

// Topo de tela com voltar e título, sem os passos (a lista do "Ver todas" e a pré ordem)
export function topoDaTela(titulo, voltarPara, ...direita) {
    const botaoVoltar = criar('a', 'botao-icone voltar');
    botaoVoltar.href = voltarPara;
    botaoVoltar.setAttribute('aria-label', 'Voltar');
    botaoVoltar.append(icone('voltar'));
    botaoVoltar.addEventListener('click', evento => { evento.preventDefault(); voltar(voltarPara); });
    return por(criar('header', 'topo-tela'), botaoVoltar, criar('h1', '', titulo), ...direita);
}

// Corrigindo uma rejeitada (parte 4): a caixa vermelha com o motivo do controle, em cima da tela
export function caixaDaCorrecao(corrigindo, titulo) {
    return por(criar('div', 'caixa-correcao'),
        por(criar('span', 'origem-titulo'), icone('alerta', 'p'), titulo),
        criar('span', 'origem-texto', `Motivo do controle: ${corrigindo.motivo || 'não informado'}`));
}

// "Da programação · 2ª da semana" (verde) ou "Fora da programação" (âmbar), conforme o rascunho.
// aoEditarJustificativa: quando vem, aparece o "Editar" da justificativa.
// Corrigindo uma rejeitada, vem junto (em cima) a caixa com o motivo do controle.
export function caixaDeOrigem(rascunho, opcoes = {}) {
    const origem = caixaDaOrigem(rascunho, opcoes);
    if (!rascunho.corrigindo) return origem;
    return por(criar('div', 'origens'), caixaDaCorrecao(rascunho.corrigindo, 'Corrigindo a abertura rejeitada'), origem);
}

function caixaDaOrigem(rascunho, { linkPreOrdem = true, aoEditarJustificativa = null } = {}) {
    if (rascunho.programacao === 'NÃO') {
        const linha = por(criar('span', 'origem-linha'), por(criar('span', 'origem-titulo'), icone('alerta', 'p'), 'Fora da programação'));
        if (aoEditarJustificativa) {
            const editar = criar('button', 'mini', 'Editar');
            editar.type = 'button';
            editar.addEventListener('click', aoEditarJustificativa);
            linha.append(editar);
        }
        return por(criar('div', 'origem fora'), linha,
            criar('span', 'origem-texto', rascunho.justificativa ? `Justificativa: ${rascunho.justificativa}` : 'Sem justificativa'));
    }
    if (rascunho.corrigindo) {   // a correção não passa pela lista: mostra só de onde ela veio
        const p = rascunho.preOrdem;
        return por(criar('div', 'origem'),
            por(criar('span', 'origem-titulo'), icone('calendario', 'p'), 'Da programação'),
            criar('span', 'origem-texto', p ? `Veio da pré ordem: ${[p.operacao, p.fazenda].filter(Boolean).join(' · ')}` : 'Aberta como programada'));
    }
    if (!rascunho.pelaLista) {
        return por(criar('div', 'origem'),
            por(criar('span', 'origem-titulo'), icone('calendario', 'p'), 'Da programação, sem a lista'),
            criar('span', 'origem-texto', 'Centro de custo que não usa a lista da semana'));
    }
    const o = rascunho.ordem;
    const titulo = por(criar('span', 'origem-titulo'), icone('calendario', 'p'), o.seq ? `Da programação · ${seqNaFrase(o.seq)} da semana` : 'Da programação');
    const linha = por(criar('span', 'origem-linha'), titulo);
    if (linkPreOrdem) {
        const ver = criar('a', 'mini', 'Ver pré ordem');
        ver.href = '#pre-ordem';
        ver.addEventListener('click', () => verOrdem(o));   // o detalhe mostra esta ordem
        linha.append(ver);
    }
    return por(criar('div', 'origem'), linha, criar('span', 'origem-texto', operacaoECentro(o)));
}

// O nome do centro de custo da ordem, como está nas listas do app: "250301" → "Tratos cana planta"
export function nomeDoCentroDeCusto(ordem) {
    const cc = String(ordem.centroCusto || '').trim();
    const reg = cc ? listas().operacoes.find(r => String(r.centroCusto).startsWith(cc + '-')) : null;
    return reg ? frase(String(reg.centroCusto).slice(cc.length + 1)) : '';
}

// "1046 APLIC MEC HERB PRE · Tratos cana planta"
export function operacaoECentro(ordem) {
    return [`${ordem.operacao || ''} ${ordem.descricao || ''}`.trim(), nomeDoCentroDeCusto(ordem)].filter(Boolean).join(' · ');
}

// Rodapé com o total à esquerda e o botão de seguir à direita
export function rodapeDoPasso({ rotulo, valor, textoBotao = 'Continuar', aoTocar }) {
    const botao = criar('button', 'botao verde');
    botao.type = 'button';
    por(botao, textoBotao, icone('seta'));
    botao.addEventListener('click', aoTocar);
    const total = por(criar('span', 'rodape-total'), criar('small', '', rotulo), criar('strong', '', valor));
    return { rodape: por(criar('footer', 'passo-rodape'), total, botao), botao, total };
}

// "7,69 ha"
export function hectares(numero) {
    return `${ha(numero)} ha`;
}

// A data de execução, curta: "hoje 23/12", "ter 29/12" ou "28/12 a 29/12"
export function datasCurtas(rascunho) {
    const { dataInicio: a, dataFim: b } = rascunho;
    if (!a) return '';
    const ddmm = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7);
    if (b && b !== a) return `${ddmm(a)} a ${ddmm(b)}`;
    return a === hojeISO() ? `hoje ${ddmm(a)}` : diaCurto(lerISO(a));
}

// ---------- Data de execução (Abrir OS e Apontar) ----------

// "Hoje, qua 23/12", "qui 24/11" ou "qua 23/12 a sex 25/12"
export function textoDasDatas(inicio, fim) {
    const dia = iso => diaCurto(lerISO(iso));
    if (!inicio) return '';
    if (!fim || inicio === fim) return inicio === hojeISO() ? `Hoje, ${dia(inicio)}` : dia(inicio);
    return `${dia(inicio)} a ${dia(fim)}`;
}

// O cartão "Data de execução" com o botão Mudar
export function blocoDeData({ inicio, fim, aoMudar }) {
    const mudar = criar('button', 'botao-pequeno', 'Mudar');
    mudar.type = 'button';
    mudar.setAttribute('aria-label', 'Mudar a data de execução');
    mudar.addEventListener('click', aoMudar);
    return por(criar('section', 'cartao linha-cartao'),
        por(criar('span', 'linha-icone'), icone('calendario')),
        por(criar('span', 'linha-textos'), criar('small', '', 'Data de execução'), criar('strong', '', textoDasDatas(inicio, fim))),
        mudar);
}

// A janela para mudar a data (um dia só ou de/até). aoSalvar(inicio, fim) recebe "aaaa-mm-dd".
export function janelaDeDatas({ inicio, fim, texto, aoSalvar }) {
    const campo = (id, rotuloTexto, valor) => {
        const entrada = criar('input', 'caixa-entrada');
        entrada.id = id;
        entrada.type = 'date';
        entrada.value = valor;
        const rotulo = criar('label', 'rotulo-campo', rotuloTexto);
        rotulo.htmlFor = id;
        return { bloco: por(criar('div', 'campo-texto'), rotulo, entrada), entrada };
    };
    const campoInicio = campo('data-inicio', 'Começa em', inicio);
    const campoFim = campo('data-fim', 'Termina em', fim);
    const soHoje = criar('button', 'botao claro', 'Só hoje');
    soHoje.type = 'button';
    const salvar = criar('button', 'botao verde', 'Salvar');
    salvar.type = 'button';
    const erro = criar('p', 'erro');
    erro.hidden = true;
    const janela = abrirJanela({
        titulo: 'Data de execução',
        conteudo: [criar('p', 'janela-texto', texto),
            por(criar('div', 'dois-campos'), campoInicio.bloco, campoFim.bloco), erro, por(criar('div', 'dois-botoes'), soHoje, salvar)]
    });
    // Mudou o começo para depois do fim: o fim acompanha
    campoInicio.entrada.addEventListener('change', () => {
        if (campoFim.entrada.value && campoInicio.entrada.value > campoFim.entrada.value) campoFim.entrada.value = campoInicio.entrada.value;
    });
    for (const campoData of [campoInicio.entrada, campoFim.entrada]) campoData.addEventListener('input', () => { erro.hidden = true; });
    soHoje.addEventListener('click', () => {
        janela.fechar();
        aoSalvar(hojeISO(), hojeISO());
    });
    salvar.addEventListener('click', () => {
        const a = campoInicio.entrada.value;
        const b = campoFim.entrada.value || a;
        if (!a) { erro.textContent = 'Escolha o dia em que começa.'; erro.hidden = false; return; }
        if (b < a) { erro.textContent = 'O dia em que termina não pode ser antes do dia em que começa.'; erro.hidden = false; return; }
        janela.fechar();
        aoSalvar(a, b);
    });
}

// ---------- Campo de área (a janela do talhão e a do carreador) ----------

export function campoDeArea(id, rotuloTexto, valor) {
    const entrada = criar('input', 'caixa-entrada');
    entrada.id = id;
    entrada.inputMode = 'decimal';
    entrada.autocomplete = 'off';
    entrada.value = ha(valor).replace(/\./g, '');
    const rotulo = criar('label', 'rotulo-campo', rotuloTexto);
    rotulo.htmlFor = id;
    return { entrada, bloco: por(criar('div', 'campo-texto'), rotulo, por(criar('div', 'caixa-com-unidade'), entrada, criar('span', '', 'ha'))) };
}
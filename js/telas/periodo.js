// =============================================================
// telas/periodo.js: o período das listas (Minhas OS e a aba PDFs)
// =============================================================
// As mesmas opções do app de hoje: todo o período, últimos 7, 30 ou 90 dias, ou escolher as datas.
// Começou dentro de Minhas OS (23/12) e veio para cá em 29/12, quando a aba PDFs ganhou o mesmo período.
// Cada tela guarda o seu próprio período; aqui ficam a conta das datas, o botão da linha do título e a janela.
import { criar, por } from '../util.js';
import { icone } from '../icones.js';
import { abrirJanela } from '../janela.js';
import { hojeISO, lerISO } from '../abertura.js';

const PERIODOS = [
    { id: 'todos', nome: 'Todo o período' },
    { id: '7', nome: 'Últimos 7 dias', dias: 7 },
    { id: '30', nome: 'Últimos 30 dias', dias: 30 },
    { id: '90', nome: 'Últimos 90 dias', dias: 90 },
    { id: 'datas', nome: 'Escolher as datas' }
];

// O período de quando a tela abre pela primeira vez. de e ate: "aaaa-mm-dd" (só no "Escolher as datas")
export function todoOPeriodo() {
    return { id: 'todos', de: '', ate: '' };
}

// [início, fim] do período em milissegundos; null = todo o período.
// "Últimos 7 dias" = hoje e os 6 dias antes (igual ao app de hoje).
export function limitesDoPeriodo(periodo) {
    if (periodo.id === 'datas') {
        const de = lerISO(periodo.de);
        if (!de) return null;
        const ate = lerISO(periodo.ate) || new Date(de);
        ate.setHours(23, 59, 59, 999);
        return [de.getTime(), ate.getTime()];
    }
    const def = PERIODOS.find(p => p.id === periodo.id);
    if (!def || !def.dias) return null;
    const inicio = new Date();
    inicio.setHours(0, 0, 0, 0);
    inicio.setDate(inicio.getDate() - (def.dias - 1));
    return [inicio.getTime(), Infinity];
}

// "Todo o período", "Últimos 7 dias", "18/12 a 23/12" ou "23/12"
export function nomeDoPeriodo(periodo) {
    if (periodo.id === 'datas') {
        const ddmm = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
        if (!periodo.de) return PERIODOS[0].nome;
        return periodo.ate && periodo.ate !== periodo.de ? `${ddmm(periodo.de)} a ${ddmm(periodo.ate)}` : ddmm(periodo.de);
    }
    return (PERIODOS.find(p => p.id === periodo.id) || PERIODOS[0]).nome;
}

// O botão da linha do título (verde quando tem um período escolhido)
export function criarBotaoDoPeriodo(aoTocar) {
    const botao = criar('button', 'botao-periodo');
    botao.type = 'button';
    botao.setAttribute('aria-haspopup', 'dialog');
    botao.addEventListener('click', aoTocar);
    return botao;
}

export function desenharBotaoDoPeriodo(botao, periodo) {
    const nome = nomeDoPeriodo(periodo);
    botao.replaceChildren(icone('calendario', 'p'), criar('span', '', nome), icone('baixo', 'p'));
    botao.classList.toggle('ativo', periodo.id !== 'todos');
    botao.setAttribute('aria-label', `Período: ${nome}. Toque para mudar`);
}

// A janela do período: as opções e, no "Escolher as datas", o primeiro e o último dia.
// explicacao: o texto de cima (qual data vale naquela tela). aoEscolher(novo) roda depois de a janela fechar.
export function escolherPeriodo({ periodo, explicacao, aoEscolher }) {
    const campo = (id, rotuloTexto, valor) => {
        const entrada = criar('input', 'caixa-entrada');
        entrada.id = id;
        entrada.type = 'date';
        entrada.value = valor;
        const rotulo = criar('label', 'rotulo-campo', rotuloTexto);
        rotulo.htmlFor = id;
        return { entrada, bloco: por(criar('div', 'campo-texto'), rotulo, entrada) };
    };
    const de = campo('periodo-de', 'De', periodo.de || hojeISO());
    const ate = campo('periodo-ate', 'Até', periodo.ate || periodo.de || hojeISO());
    const erro = criar('p', 'erro');
    erro.hidden = true;
    const aplicar = criar('button', 'botao verde', 'Mostrar esse período');
    aplicar.type = 'button';
    const datas = por(criar('div', 'periodo-datas'), por(criar('div', 'dois-campos'), de.bloco, ate.bloco), erro, aplicar);
    datas.hidden = periodo.id !== 'datas';

    const opcoes = criar('div', 'opcoes');
    for (const p of PERIODOS) {
        const marcada = p.id === periodo.id;
        const botao = criar('button', marcada ? 'opcao marcada' : 'opcao');
        botao.type = 'button';
        botao.dataset.periodo = p.id;
        por(botao, por(criar('span', 'opcao-textos'), criar('strong', '', p.nome),
            p.id === 'datas' && marcada ? criar('small', '', nomeDoPeriodo(periodo)) : null), marcada ? icone('certo') : null);
        botao.addEventListener('click', () => {
            if (p.id === 'datas') { datas.hidden = false; de.entrada.focus(); return; }   // mostra o De e o Até
            janela.fechar();
            aoEscolher({ id: p.id, de: '', ate: '' });
        });
        opcoes.append(botao);
    }

    // Mudou o primeiro dia para depois do último: o último acompanha
    de.entrada.addEventListener('change', () => { if (ate.entrada.value && de.entrada.value > ate.entrada.value) ate.entrada.value = de.entrada.value; });
    for (const entrada of [de.entrada, ate.entrada]) entrada.addEventListener('input', () => { erro.hidden = true; });
    aplicar.addEventListener('click', () => {
        const a = de.entrada.value;
        const b = ate.entrada.value || a;
        if (!a) { erro.textContent = 'Escolha o primeiro dia.'; erro.hidden = false; return; }
        if (b < a) { erro.textContent = 'O último dia não pode ser antes do primeiro.'; erro.hidden = false; return; }
        janela.fechar();
        aoEscolher({ id: 'datas', de: a, ate: b });
    });

    const janela = abrirJanela({
        titulo: 'Período',
        conteudo: [criar('p', 'janela-texto', explicacao), opcoes, datas]
    });
}
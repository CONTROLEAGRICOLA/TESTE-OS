// =============================================================
// telas/abrir-janela.js: a janela do Abrir OS ("A OS está na programação?")
// e a da justificativa, quando está fora da programação
// =============================================================
import { criar, por } from '../util.js';
import { icone } from '../icones.js';
import { abrirJanela } from '../janela.js';
import { listas } from '../dados.js';
import { comecar } from '../abertura.js';

// Um botão grande da janela (Sim ou Não)
function escolha(titulo, sub, verde, aoTocar) {
    const botao = criar('button', verde ? 'escolha verde' : 'escolha');
    botao.type = 'button';
    por(botao, por(criar('span', 'escolha-textos'), criar('strong', '', titulo), criar('small', '', sub)), icone('seta'));
    botao.addEventListener('click', aoTocar);
    return botao;
}

// Tocou em "Abrir OS" na Início
export function abrirPerguntaDaProgramacao() {
    const texto = criar('p', 'janela-texto', 'Se estiver, você escolhe a ordem na lista da semana e o app já traz fazenda, talhões e insumos.');
    let janela = null;
    const sim = escolha('Sim, está na programação', 'Escolher na lista da semana', true, () => {
        janela.fechar();
        location.hash = '#abrir/lista';
    });
    const nao = escolha('Não, está fora da programação', 'Vai pedir a justificativa', false, () => {
        janela.fechar();
        abrirJustificativa({
            aoConfirmar: justificativa => {
                comecar({ programacao: 'NÃO', justificativa });
                location.hash = '#abrir/onde';
            },
            aoVoltar: abrirPerguntaDaProgramacao
        });
    });
    janela = abrirJanela({ titulo: 'A OS está na programação?', conteudo: [texto, sim, nao] });
}

// A justificativa do "fora da programação". Obrigatória ou não, conforme as Configurações do portal.
export function abrirJustificativa({ inicial = '', aoConfirmar, aoVoltar = null }) {
    const obrigatoria = !!listas().regras.obrigatorios.justificativa;
    const texto = criar('p', 'janela-texto', 'Conte por que essa OS não está na programação.');

    const rotulo = por(criar('label', 'rotulo-campo'), 'Justificativa ', criar('span', obrigatoria ? 'exigido' : 'opcional', obrigatoria ? '(obrigatória)' : '(opcional)'));
    const caixa = criar('textarea', 'caixa-entrada');
    caixa.id = 'justificativa';
    caixa.rows = 3;
    caixa.maxLength = 500;
    caixa.placeholder = 'Escreva o motivo da quebra de programação...';
    caixa.value = inicial;
    rotulo.htmlFor = caixa.id;

    const erro = criar('p', 'erro');
    erro.setAttribute('role', 'alert');
    erro.hidden = true;

    const confirmar = criar('button', 'botao verde', 'Confirmar e avançar');
    confirmar.type = 'button';
    const partes = [texto, por(criar('div', 'campo-texto'), rotulo, caixa), erro, confirmar];
    if (aoVoltar) {
        const voltar = criar('button', 'botao-texto', 'Voltar');
        voltar.type = 'button';
        partes.push(voltar);
        voltar.addEventListener('click', () => { janela.fechar(); aoVoltar(); });
    }
    caixa.addEventListener('input', () => { erro.hidden = true; });
    const janela = abrirJanela({ titulo: 'Fora da programação', conteudo: partes });
    caixa.focus();

    confirmar.addEventListener('click', () => {
        const valor = caixa.value.trim();
        if (obrigatoria && !valor) {
            erro.textContent = 'Escreva a justificativa para continuar.';
            erro.hidden = false;
            caixa.focus();
            return;
        }
        janela.fechar();
        aoConfirmar(valor);
    });
}

// =============================================================
// telas/abrir-enviar.js: Abrir OS · passo 4 — Revisar e enviar
// =============================================================
// "Confira antes de enviar": o resumo de cada passo (com o Editar dele), o que mudou da pré ordem,
// o PEA e a observação. Enviar manda o mesmo pacote do app de hoje (salvar_os).
// Sem sinal (ou se a conexão cair no meio), a OS fica guardada no celular e vai sozinha depois.
import { criar, por, recado, ha, codigoENome, substituirTela, voltarParaAba, vibrar } from '../util.js';
import { icone } from '../icones.js';
import { abrirJanela } from '../janela.js';
import { sessaoAtual } from '../sessao.js';
import * as dados from '../dados.js';
import * as servidor from '../servidor.js';
import * as abertura from '../abertura.js';
import { guardarNaFila } from '../fila.js';
import { topoDoPasso, hectares, datasCurtas } from './abrir-comum.js';
import { abrirJustificativa } from './abrir-janela.js';
import { textoDaMudanca } from './abrir-operacao.js';

export function mostrarEnviar(tela) {
    const r = abertura.rascunhoAtual();
    if (!r) { substituirTela('#inicio'); return null; }   // abriu o app direto aqui: começa pela Início
    const exige = dados.listas().regras.obrigatorios;

    const corpo = criar('div', 'corpo-passo');
    const botao = criar('button', 'botao verde botao-enviar');
    botao.type = 'button';
    const nota = criar('p', 'rodape-nota', 'Sem sinal? Fica guardada e envia sozinha quando voltar.');
    const rodape = por(criar('footer', 'passo-rodape coluna'), botao, nota);
    tela.replaceChildren(por(criar('section', 'pagina passo'), topoDoPasso(4, '#abrir/operacao', r.corrigindo ? 'Corrigir OS' : 'Abrir OS'), corpo, rodape));
    let enviando = false;
    desenharBotao();
    botao.addEventListener('click', enviar);
    desenhar();
    return null;

    // ---------- Desenho ----------

    function desenhar() {
        corpo.replaceChildren();
        por(corpo,
            criar('h2', 'titulo-revisar', 'Confira antes de enviar'),
            r.programacao === 'NÃO' ? blocoFora() : null,
            blocoOnde(),
            blocoOperacao(),
            blocoInsumos(),
            blocoPreOrdem(),
            campoPEA(),
            campoObservacao());
    }

    function desenharBotao() {
        botao.disabled = enviando;
        botao.replaceChildren();
        if (enviando) {
            const roda = icone('carregando');
            roda.classList.add('girando');
            por(botao, roda, 'Enviando...');
        } else {
            por(botao, icone('enviar'), r.corrigindo ? 'Enviar a correção' : 'Enviar para o controle');
        }
    }

    // Um bloco do resumo, com o "Editar" que volta para o passo
    function bloco(titulo, passosAtras, ...pares) {
        const editar = criar('button', 'editar', 'Editar');
        editar.type = 'button';
        editar.setAttribute('aria-label', `Editar ${titulo.toLowerCase()}`);
        editar.addEventListener('click', () => history.go(-passosAtras));   // Revisar → Operação → Onde
        return por(criar('section', 'bloco-revisar'),
            por(criar('div', 'bloco-revisar-topo'), criar('h3', 'rotulo', titulo), editar),
            ...pares);
    }

    // Uma linha "nome ........ valor". Vazio: "falta preencher" (obrigatório) ou "em branco (opcional)"
    function par(nome, valor, campo) {
        const vazio = valor === '' || valor === null || valor === undefined;
        const opcional = vazio && campo && !exige[campo];
        const b = criar('b', vazio && !opcional ? 'falta' : (vazio ? 'em-branco' : ''), vazio ? (opcional ? 'em branco (opcional)' : 'falta preencher') : valor);
        return por(criar('div', 'par'), criar('span', '', nome), b);
    }

    function blocoFora() {
        const editar = criar('button', 'editar', 'Editar');
        editar.type = 'button';
        editar.setAttribute('aria-label', 'Editar a justificativa');
        editar.addEventListener('click', () => abrirJustificativa({ inicial: r.justificativa, aoConfirmar: texto => { r.justificativa = texto; desenhar(); } }));
        return por(criar('section', 'bloco-revisar fora'),
            icone('alerta'),
            por(criar('p', ''), criar('b', '', 'Fora da programação. '), r.justificativa ? `Justificativa: ${r.justificativa}` : 'Sem justificativa.'),
            editar);
    }

    function blocoOnde() {
        const talhoes = abertura.talhoesDaOS().map(t => (t.num.includes('Rateio') ? `carreador 6666 (${ha(t.areaParcial)})` : `${t.num} (${ha(t.areaParcial)})`)).join(' · ');
        const area = talhoes ? `${hectares(abertura.areaTotal())}${r.dataInicio ? ' · ' + datasCurtas(r) : ''}` : '';
        return bloco('Onde', 2,
            par('Fazenda', r.fazenda ? `${r.fazenda.codigo} · ${r.fazenda.nome}` : '', 'fazenda'),
            par('Talhões', talhoes, 'talhoes'),
            par('Área', area, 'talhoes'));
    }

    function blocoOperacao() {
        const pares = [
            par('Operação', r.operacao, 'operacao'),
            par('Centro de custo', r.centroCusto ? codigoENome(r.centroCusto) : '', 'centro_custo')
        ];
        const vazao = abertura.vazaoParaEnviar();
        if (abertura.operacaoPedeVazao() || vazao !== '') pares.push(par('Vazão', vazao !== '' ? `${vazao.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m³/ha` : ''));
        pares.push(par('Equipamentos', r.equipamentos.map(e => e.nome).join(' · '), 'equipamentos'));
        return bloco('Operação', 1, ...pares);
    }

    function blocoInsumos() {
        if (!abertura.operacaoUsaInsumo()) return null;
        if (!r.insumos.length) {
            // Sem operação escolhida (quando ela é opcional) não dá para saber se usa insumo: não cobra
            const falta = exige.insumos && !!r.operacao;
            return bloco('Insumos', 1, por(criar('div', 'par'), criar('span', '', 'Insumos'),
                criar('b', falta ? 'falta' : 'em-branco', falta ? 'falta preencher' : 'nenhum (opcional)')));
        }
        return bloco('Insumos', 1, ...r.insumos.map(item => {
            const fora = abertura.faixaDaDose(item);
            const dose = abertura.doseDe(item);
            return por(criar('div', 'insumo-revisar'),
                por(criar('div', 'insumo-revisar-linha'),
                    criar('b', '', item.desc),
                    por(criar('span', ''), dose > 0 ? `${String(dose).replace('.', ',')} ${item.un}/ha · ` : 'sem dose · ', criar('b', '', `${ha(abertura.totalDe(item))} ${item.un}`))),
                fora ? por(criar('span', 'item-faixa aviso'), icone('alerta', 'p'), `${fora.tipo === 'min' ? 'Abaixo do mínimo' : 'Acima do máximo'} (${String(fora.limite).replace('.', ',')} ${item.un}/ha)`) : null);
        }));
    }

    // Veio da pré ordem: o que mudou (tudo) e o que fica para depois
    function blocoPreOrdem() {
        const comparacao = abertura.comparacaoComPreOrdem();
        if (!comparacao) return null;
        const { mudancas, depois } = comparacao;
        if (!mudancas.length && !depois) return por(criar('p', 'estado-pre igual'), icone('certo', 'p'), 'Igual à pré ordem');
        const partes = [];
        if (mudancas.length) {
            partes.push(por(criar('div', 'estado-pre mudou'),
                por(criar('p', ''), icone('alerta', 'p'), 'Você mudou a pré ordem'),
                por(criar('ul', ''), ...mudancas.map(textoDaMudanca))));
        }
        if (depois) {
            partes.push(por(criar('p', 'estado-pre depois'), icone('calendario', 'p'),
                `Fica para depois: ${depois.talhoes.length > 1 ? 'talhões' : 'talhão'} ${depois.talhoes.join(', ')} (${hectares(depois.area)})`));
        }
        return por(criar('div', 'estado-pre-caixa'), ...partes);
    }

    function campoPEA() {
        const entrada = criar('input', 'linha-entrada');
        entrada.id = 'pea';
        entrada.autocomplete = 'off';
        entrada.placeholder = exige.pea ? 'Nº da permissão (obrigatório)' : 'Nº da permissão (opcional)';
        entrada.value = r.pea;
        entrada.addEventListener('input', () => { r.pea = entrada.value; entrada.closest('label').classList.remove('com-erro'); });
        return por(criar('label', 'linha-campo'), criar('span', '', 'PEA'), entrada);
    }

    function campoObservacao() {
        const caixa = criar('textarea', 'caixa-entrada');
        caixa.id = 'observacao';
        caixa.rows = 3;
        caixa.maxLength = 1000;
        caixa.placeholder = 'Informações do campo para o controle...';
        caixa.value = r.observacao;
        caixa.addEventListener('input', () => { r.observacao = caixa.value; caixa.classList.remove('com-erro'); });
        const rotulo = por(criar('label', 'rotulo-campo'), 'Observação ', criar('span', exige.observacao ? 'exigido' : 'opcional', exige.observacao ? '(obrigatória)' : '(opcional)'));
        rotulo.htmlFor = caixa.id;
        return por(criar('section', 'campo-texto'), rotulo, caixa);
    }

    // ---------- Enviar ----------

    async function enviar() {
        if (enviando) return;
        const sessao = sessaoAtual();
        if (!sessao) return;
        const guardada = dados.programacao(sessao.cracha);
        const problema = abertura.conferir('enviar', { ccsComLista: guardada && guardada.dados ? guardada.dados.ccsComLista : null });
        if (problema) { vibrar('erro'); mostrarProblema(problema); return; }

        const pacote = abertura.montarPacote({ cracha: sessao.cracha, nome: sessao.nome });
        if (!navigator.onLine) { concluir(guardarNaFila(pacote), true); return; }

        enviando = true;
        desenharBotao();
        try {
            const res = await servidor.salvarOS(pacote);
            if (res.success) { concluir(pacote, false, res.codigoTemp || pacote.codigoTemp); return; }
            enviando = false;
            desenharBotao();
            avisarRecusa(res);
        } catch (erro) {
            // A conexão caiu ou o servidor não respondeu: guarda no celular e manda sozinho depois
            // (se ele chegou a gravar, o servidor reconhece o mesmo código e não duplica)
            concluir(guardarNaFila(pacote), true);
        }
    }

    function concluir(pacote, guardada, codigoTemp = pacote.codigoTemp) {
        const cracha = pacote.solicitante_cracha;
        abertura.terminar({ pacote, codigoTemp, guardada });
        if (!guardada) dados.atualizarDepoisDeEnviar(cracha);   // por trás: a OS nova e a programação atualizada
        voltarParaAba('#inicio');   // a Início mostra o comprovante
    }

    function mostrarProblema(problema) {
        recado(problema.mensagem);
        if (problema.passo === 'enviar') {
            const alvo = problema.campo === 'pea' ? corpo.querySelector('#pea').closest('label')
                : problema.campo === 'observacao' ? corpo.querySelector('#observacao') : null;
            if (alvo) {
                alvo.classList.add('com-erro');
                (alvo.querySelector('input') || alvo).focus();
            }
            if (problema.campo === 'justificativa') abrirJustificativa({ inicial: r.justificativa, aoConfirmar: texto => { r.justificativa = texto; desenhar(); } });
            return;
        }
        // Falta algo de um passo anterior: volta para ele
        setTimeout(() => history.go(problema.passo === 'onde' ? -2 : -1), 900);
    }

    // O servidor não aceitou: mostra o porquê. A OS continua na tela para corrigir ou tentar de novo.
    function avisarRecusa(res) {
        vibrar('erro');
        const ok = criar('button', 'botao verde', 'Entendi');
        ok.type = 'button';
        const texto = res.recusada
            ? 'O servidor não aceitou esta OS:'
            : 'O servidor não conseguiu gravar agora. Confira e tente de novo:';
        const janela = abrirJanela({
            titulo: res.recusada ? 'A OS não foi aceita' : 'Não deu para enviar',
            conteudo: [criar('p', 'janela-texto', texto), criar('p', 'erro', String(res.error || 'Erro sem explicação.')), ok]
        });
        ok.addEventListener('click', () => janela.fechar());
    }
}
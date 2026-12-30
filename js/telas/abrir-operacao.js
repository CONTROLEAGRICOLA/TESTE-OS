// =============================================================
// telas/abrir-operacao.js: Abrir OS · passo 3 — Operação
// =============================================================
// Centro de custo, operação (e a vazão, quando a operação pede), equipamentos e insumos com dose e total.
// Pela lista, tudo já vem da pré ordem; o líder pode mudar (e o app mostra o que mudou).
import { criar, por, recado, codigoENome, frase, ha, substituirTela, voltar, vibrar } from '../util.js';
import { icone } from '../icones.js';
import { abrirEscolha, abrirJanela } from '../janela.js';
import { sessaoAtual } from '../sessao.js';
import * as dados from '../dados.js';
import * as abertura from '../abertura.js';
import { topoDoPasso, caixaDeOrigem, rodapeDoPasso, hectares } from './abrir-comum.js';
import { abrirJustificativa } from './abrir-janela.js';

// As mudanças da pré ordem que são deste passo (as dos talhões aparecem no passo Onde)
const TIPOS_DESTE_PASSO = ['Operação', 'Centro de custo', 'Insumo', 'Dose', 'Equipamento'];

export function mostrarOperacao(tela) {
    const r = abertura.rascunhoAtual();
    if (!r) { substituirTela('#inicio'); return null; }   // abriu o app direto aqui: começa pela Início

    const corpo = criar('div', 'corpo-passo');
    const { rodape, total } = rodapeDoPasso({ rotulo: 'Área', valor: '', aoTocar: continuar });
    tela.replaceChildren(por(criar('section', 'pagina passo'), topoDoPasso(3, '#abrir/onde', r.corrigindo ? 'Corrigir OS' : 'Abrir OS'), corpo, rodape));
    let caixaDaPreOrdem = null;   // "Igual à pré ordem" / "Você mudou": redesenha sozinha quando muda a dose
    desenhar();
    return null;

    // ---------- Desenho ----------

    function desenhar(foco = null) {
        corpo.replaceChildren();
        caixaDaPreOrdem = r.preOrdem ? criar('div', 'estado-pre-caixa') : null;
        por(corpo,
            caixaDeOrigem(r, { aoEditarJustificativa: r.programacao === 'NÃO' ? editarJustificativa : null }),
            r.faltouNaOperacao.length ? por(criar('p', 'aviso-caixa'), icone('alerta', 'p'),
                `A pré ordem tem ${r.faltouNaOperacao.join(' e ')}, que não ${r.faltouNaOperacao.length > 1 ? 'estão' : 'está'} no cadastro do app. Escolha à mão.`) : null,
            blocoCentroEOperacao(),
            blocoVazao(),
            blocoEquipamentos(),
            blocoInsumos(),
            caixaDaPreOrdem);
        desenharPreOrdem();
        total.replaceChildren(criar('small', '', 'Área'), criar('strong', '', hectares(abertura.areaTotal())));
        if (foco) {
            const alvo = corpo.querySelector(foco);
            if (alvo) alvo.focus();
        }
    }

    // ---------- Centro de custo e operação ----------

    function campo(rotulo, valor, vazio, nome, aoTocar) {
        const botao = criar('button', valor ? 'seletor' : 'seletor vazio');
        botao.type = 'button';
        botao.dataset.campo = nome;
        por(botao, por(criar('span', 'seletor-textos'), criar('small', '', rotulo), criar('b', '', valor || vazio)), icone('baixo'));
        botao.addEventListener('click', aoTocar);
        return botao;
    }

    function blocoCentroEOperacao() {
        const cc = campo('Centro de custo', r.centroCusto ? codigoENome(r.centroCusto) : '', 'Escolher', 'centro_custo', escolherCentro);
        const op = campo('Operação', r.operacao, r.centroCusto ? 'Escolher' : 'Escolha o centro de custo antes', 'operacao', escolherOperacao);
        return por(criar('section', 'cartao grupo-seletores'), cc, criar('span', 'divisor'), op);
    }

    function escolherCentro() {
        abrirEscolha({
            titulo: 'Centro de custo',
            dica: 'Buscar centro de custo',
            itens: abertura.centrosDeCusto(),
            rotulo: cc => codigoENome(cc),
            marcado: cc => cc === r.centroCusto,
            vazio: 'Nenhum centro de custo com esse nome.',
            aoEscolher: cc => {
                abertura.escolherCentroCusto(cc);
                desenhar('[data-campo="centro_custo"]');
                if (!r.operacao) escolherOperacao();   // já pede a operação
            }
        });
    }

    function escolherOperacao() {
        if (!r.centroCusto) { escolherCentro(); return; }
        const vazao = dados.listas().regras.vazao;
        abrirEscolha({
            titulo: 'Operação',
            dica: 'Buscar operação',
            itens: abertura.operacoesDoCentro(r.centroCusto),
            rotulo: op => op,
            detalhe: op => (vazao.includes((String(op).match(/^(\d+)/) || [])[1]) ? 'pede a vazão' : ''),
            marcado: op => op === r.operacao,
            vazio: 'Nenhuma operação com esse nome neste centro de custo.',
            aoEscolher: op => {
                abertura.escolherOperacao(op);
                desenhar(abertura.operacaoPedeVazao() ? '#vazao' : '[data-campo="operacao"]');
            }
        });
    }

    // ---------- Vazão (só quando a operação pede, ou já tem valor) ----------

    function blocoVazao() {
        const pede = abertura.operacaoPedeVazao();
        if (!pede && !String(r.vazao || '').trim()) return null;
        const entrada = criar('input', 'caixa-entrada');
        entrada.id = 'vazao';
        entrada.inputMode = 'decimal';
        entrada.autocomplete = 'off';
        entrada.placeholder = 'Ex.: 150';
        entrada.value = r.vazao;
        entrada.addEventListener('input', () => { r.vazao = entrada.value; });
        const rotulo = por(criar('label', 'rotulo-campo'), 'Vazão ', criar('span', pede ? 'exigido' : 'opcional', pede ? '(obrigatória)' : '(opcional)'));
        rotulo.htmlFor = entrada.id;
        return por(criar('section', 'campo-texto'), rotulo, por(criar('div', 'caixa-com-unidade'), entrada, criar('span', '', 'm³/ha')));
    }

    // ---------- Equipamentos ----------

    function blocoEquipamentos() {
        const chips = r.equipamentos.map(e => {
            const tirar = criar('button', 'chip-tirar');
            tirar.type = 'button';
            tirar.setAttribute('aria-label', `Tirar ${e.nome}`);
            tirar.append(icone('fechar', 'p'));
            tirar.addEventListener('click', () => { abertura.tirarEquipamento(e.nome); desenhar('.botao-mais.equipamentos'); });
            return por(criar('span', 'chip com-tirar'), e.nome, criar('small', '', e.foraDoCadastro ? 'fora do cadastro' : frase(e.propriedade || 'PRÓPRIO')), tirar);
        });
        const mais = criar('button', 'botao-mais equipamentos');
        mais.type = 'button';
        por(mais, icone('mais', 'p'), 'Adicionar');
        mais.addEventListener('click', adicionarEquipamento);
        return por(criar('section', 'bloco-operacao'),
            criar('h2', 'rotulo', 'Equipamentos'),
            por(criar('div', 'chips'), ...chips, mais));
    }

    function adicionarEquipamento() {
        const ja = e => r.equipamentos.some(x => x.nome === e.nome);
        abrirEscolha({
            titulo: 'Adicionar equipamento',
            dica: 'Número da frota ou nome',
            itens: texto => abertura.buscarEquipamentos(texto),
            rotulo: e => e.nome,
            detalhe: e => `C.C ${e.colB || '-'} · ${frase(e.propriedade || 'PRÓPRIO')}`,
            marcado: ja,
            bloqueado: e => (ja(e) ? 'Esse equipamento já está na OS.' : ''),
            focarBusca: true,
            semBusca: 'Digite o número da frota ou o nome do equipamento.',
            vazio: 'Nenhum equipamento com esse número ou nome.',
            aoEscolher: e => { abertura.adicionarEquipamento(e); desenhar('.botao-mais.equipamentos'); }
        });
    }

    // ---------- Insumos ----------

    function blocoInsumos() {
        if (!abertura.operacaoUsaInsumo()) {
            return por(criar('section', 'bloco-operacao'), criar('h2', 'rotulo', 'Insumos'),
                criar('p', 'vazio-detalhe', 'Esta operação não usa insumo.'));
        }
        const cabeca = por(criar('div', 'bloco-cabeca'), criar('h2', 'rotulo', 'Insumos'), criar('span', 'dica', `total para ${hectares(abertura.areaTotal())}`));
        const mais = criar('button', 'botao-mais insumos');
        mais.type = 'button';
        por(mais, icone('mais', 'p'), 'Adicionar insumo');
        mais.addEventListener('click', adicionarInsumo);
        const itens = r.insumos.map(itemDeInsumo);
        return por(criar('section', 'bloco-operacao'), cabeca,
            por(criar('div', 'cartao lista-insumos'), ...itens, mais));
    }

    // Um insumo: nome e código, a dose (digita) e o total (dose × área), e o aviso de fora da faixa
    function itemDeInsumo(item) {
        const entrada = criar('input', 'caixa-dose');
        entrada.id = `dose-${item.cod}`;
        entrada.dataset.cod = item.cod;
        entrada.inputMode = 'decimal';
        entrada.autocomplete = 'off';
        entrada.placeholder = '0';
        entrada.value = String(item.dose || '').replace('.', ',');
        entrada.setAttribute('aria-label', `Dose de ${item.desc} (${item.un}/ha)`);
        const totalEl = criar('b', '', '');
        const faixa = criar('span', 'item-faixa aviso');

        const atualizar = () => {
            totalEl.textContent = `${ha(abertura.totalDe(item))} ${item.un}`;
            const fora = abertura.faixaDaDose(item);
            faixa.replaceChildren();
            faixa.hidden = !fora;
            if (fora) por(faixa, icone('alerta', 'p'), `${fora.tipo === 'min' ? 'Abaixo do mínimo' : 'Acima do máximo'} (${String(fora.limite).replace('.', ',')} ${item.un}/ha)`);
        };
        entrada.addEventListener('input', () => {
            abertura.mudarDose(item.cod, entrada.value);
            atualizar();
            desenharPreOrdem();
        });
        atualizar();

        const tirar = criar('button', 'botao-icone tirar-insumo');
        tirar.type = 'button';
        tirar.setAttribute('aria-label', `Tirar ${item.desc}`);
        tirar.append(icone('fechar'));
        tirar.addEventListener('click', () => { abertura.tirarInsumo(item.cod); desenhar('.botao-mais.insumos'); });

        const rotulo = criar('label', 'dose-rotulo', 'Dose');
        rotulo.htmlFor = entrada.id;
        return por(criar('div', 'insumo'),
            por(criar('div', 'insumo-topo'), por(criar('span', 'item-nome'), item.desc, ' ', criar('small', '', item.cod)), tirar),
            por(criar('div', 'insumo-linha'),
                rotulo, entrada, criar('span', 'dose-un', `${item.un}/ha`),
                por(criar('span', 'insumo-total'), 'Total ', totalEl)),
            faixa);
    }

    function adicionarInsumo() {
        const ja = i => r.insumos.some(x => x.cod === String(i.cod));
        abrirEscolha({
            titulo: 'Adicionar insumo',
            dica: 'Código ou nome do insumo',
            itens: texto => abertura.buscarInsumos(texto),
            rotulo: i => i.desc,
            detalhe: i => `${i.cod} · ${i.un}`,
            marcado: ja,
            bloqueado: i => (ja(i) ? 'Esse insumo já está na OS.' : ''),
            focarBusca: true,
            semBusca: 'Digite o código ou o nome do insumo.',
            vazio: 'Nenhum insumo com esse código ou nome.',
            aoEscolher: i => { abertura.adicionarInsumo(i); desenhar(`[data-cod="${CSS.escape(String(i.cod))}"]`); }
        });
    }

    // ---------- Pré ordem: igual ou o que mudou (operação, centro de custo, insumos, doses, equipamentos) ----------

    function desenharPreOrdem() {
        if (!caixaDaPreOrdem) return;
        const comparacao = abertura.comparacaoComPreOrdem();
        const mudancas = comparacao ? comparacao.mudancas.filter(m => TIPOS_DESTE_PASSO.includes(m.tipo)) : [];
        caixaDaPreOrdem.replaceChildren(mudancas.length
            ? por(criar('div', 'estado-pre mudou'),
                por(criar('p', ''), icone('alerta', 'p'), 'Você mudou a pré ordem'),
                por(criar('ul', ''), ...mudancas.map(textoDaMudanca)))
            : por(criar('p', 'estado-pre igual'), icone('certo', 'p'), 'Igual à pré ordem'));
    }

    // ---------- Justificativa (fora da programação) ----------

    function editarJustificativa() {
        abrirJustificativa({ inicial: r.justificativa, aoConfirmar: texto => { r.justificativa = texto; desenhar(); } });
    }

    // ---------- Continuar ----------

    function continuar() {
        const guardada = dados.programacao(sessaoAtual().cracha);
        const problema = abertura.conferir('operacao', { ccsComLista: guardada && guardada.dados ? guardada.dados.ccsComLista : null });
        if (!problema) { location.hash = '#abrir/enviar'; return; }
        vibrar('erro');
        if (problema.passo === 'onde') { recado(problema.mensagem); voltar('#abrir/onde'); return; }
        if (problema.campo === 'lista') { avisarListaDoCentro(problema.mensagem); return; }
        recado(problema.mensagem);
        const alvo = {
            centro_custo: '[data-campo="centro_custo"]', operacao: '[data-campo="operacao"]', vazao: '#vazao',
            equipamentos: '.botao-mais.equipamentos', insumos: '.botao-mais.insumos'
        }[problema.campo] || (problema.campo.startsWith('dose:') ? `[data-cod="${CSS.escape(problema.campo.slice(5))}"]` : null);
        const el = alvo ? corpo.querySelector(alvo) : null;
        if (el) {
            el.classList.add('com-erro');
            el.addEventListener('input', () => el.classList.remove('com-erro'), { once: true });
            el.focus();
            if (el.matches('[data-campo]')) setTimeout(() => el.classList.remove('com-erro'), 2500);
        }
    }

    // Centro de custo que usa a lista, aberto à mão: explica e oferece voltar para a lista
    function avisarListaDoCentro(mensagem) {
        const lista = criar('button', 'botao verde', 'Voltar para a lista');
        lista.type = 'button';
        const entendi = criar('button', 'botao claro', 'Entendi');
        entendi.type = 'button';
        const janela = abrirJanela({ titulo: 'Este centro de custo usa a lista', conteudo: [criar('p', 'janela-texto', mensagem), por(criar('div', 'dois-botoes'), entendi, lista)] });
        entendi.addEventListener('click', () => janela.fechar());
        lista.addEventListener('click', () => { janela.fechar(); location.hash = '#abrir/lista'; });
    }
}

// "Dose 4012 TEBUTHIURON: 1,00 L/ha → 1,50 L/ha"
export function textoDaMudanca(m) {
    return criar('li', '', `${m.tipo}${m.item ? ' ' + m.item : ''}: ${m.antes} → ${m.depois}`);
}
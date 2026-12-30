// =============================================================
// telas/abrir-lista.js: a programação da semana, inteira
// =============================================================
// Duas portas para a mesma lista:
//   #abrir/lista  (Abrir OS · passo 1): tocou numa ordem, já vai para o passo Onde com fazenda e talhões.
//   #programacao  ("Ver todas" da Início): tocou numa ordem, abre o detalhe da pré ordem.
// Ordem sem nada para abrir (já aberta ou ainda em colheita) sempre abre o detalhe.
import { criar, por, recado, diaEHora, ha, animar } from '../util.js';
import { esqueleto } from '../esqueleto.js';
import { icone } from '../icones.js';
import { sessaoAtual } from '../sessao.js';
import * as dados from '../dados.js';
import { ordensDaSemana, situacaoDoTalhao, statusDaOrdem, montarGrupos, seqCurta } from '../regras.js';
import { comecar, verOrdem } from '../abertura.js';
import { topoDoPasso, topoDaTela, hectares, operacaoECentro } from './abrir-comum.js';

const NOME_DO_PROGRAMA = { AEREA: 'AÉREA', FERTIRRIGACAO: 'FERTIRRIGAÇÃO' };
const CLASSE_DO_STATUS = { 'Concluído': 'verde', 'Aberto': 'azul', 'Em colheita': 'ambar', 'A abrir': 'cinza' };
const FILTROS = [['abrir', 'Para abrir'], ['abertas', 'Já abertas'], ['todas', 'Todas']];
const filtroEscolhido = { abrir: null, ver: null };   // lembra o filtro de cada porta enquanto o app está aberto

export function mostrarListaDaProgramacao(tela, { modo = 'abrir' } = {}) {
    const sessao = sessaoAtual();
    const abrindo = modo === 'abrir';
    const lista = criar('div', 'lista-ordens');
    const filtros = criar('div', 'filtros');
    filtros.setAttribute('role', 'group');
    filtros.setAttribute('aria-label', 'Mostrar');
    const nota = criar('p', 'nota');
    nota.hidden = true;

    let topo;
    let cabeca = null;
    let rodape = null;
    if (abrindo) {
        topo = topoDoPasso(1, '#inicio');
        cabeca = por(criar('div', 'titulo-passo'),
            criar('h2', '', 'Programação da semana'),
            criar('p', '', 'Escolha a ordem que você vai abrir. O app já traz fazenda, talhões, operação e insumos.'));
        const semLista = criar('button', 'botao claro', 'Preencher sem a lista');
        semLista.type = 'button';
        semLista.addEventListener('click', () => {
            comecar({ programacao: 'SIM' });
            location.hash = '#abrir/onde';
        });
        rodape = por(criar('div', 'sem-lista'), criar('p', '', 'O centro de custo não usa a lista da semana?'), semLista);
    } else {
        topo = topoDaTela('Programação da semana', '#inicio');
    }

    tela.replaceChildren(por(criar('section', 'pagina passo'), topo,
        por(criar('div', 'corpo-passo'), cabeca, filtros, nota, lista, rodape)));

    let buscando = false;

    function desenhar() {
        const guardada = dados.programacao(sessao.cracha);
        const { fazendas } = dados.listas();
        const grupos = abrindo ? null : montarGrupos(dados.minhasOS(sessao.cracha), dados.canceladasVistas(sessao.cracha));
        const ordens = guardada ? ordensDaSemana(guardada.dados) : [];
        const comSituacao = ordens.map(ordem => {
            const situacoes = (ordem.talhoes || []).map(t => ({ t, ...situacaoDoTalhao(ordem, t, fazendas) }));
            return {
                ordem, situacoes,
                podeAbrir: situacoes.some(s => s.livre),
                jaAberta: situacoes.some(s => s.fechado || s.parcial),
                status: grupos ? statusDaOrdem(ordem, fazendas, grupos) : ''
            };
        });
        const separadas = {
            abrir: comSituacao.filter(x => x.podeAbrir),
            abertas: comSituacao.filter(x => !x.podeAbrir && x.jaAberta),
            todas: comSituacao
        };

        // O filtro: na primeira vez, "Para abrir" no Abrir OS (se tiver alguma) e "Todas" no Ver todas
        if (!filtroEscolhido[modo]) filtroEscolhido[modo] = abrindo && separadas.abrir.length ? 'abrir' : 'todas';
        const filtro = filtroEscolhido[modo];
        filtros.replaceChildren(...FILTROS.map(([chave, nome]) => {
            const botao = por(criar('button', 'filtro'), nome, criar('small', '', String(separadas[chave].length)));
            botao.type = 'button';
            botao.setAttribute('aria-pressed', String(filtro === chave));
            botao.addEventListener('click', () => {
                const deOnde = FILTROS.findIndex(([c]) => c === filtroEscolhido[modo]);
                const praOnde = FILTROS.findIndex(([c]) => c === chave);
                filtroEscolhido[modo] = chave;
                desenhar();
                // A lista nova chega do lado do filtro (o de depois vem da direita)
                if (praOnde !== deOnde) animar(lista, praOnde > deOnde ? 'anima-lista-direita' : 'anima-lista-esquerda');
            });
            return botao;
        }));
        filtros.hidden = !ordens.length;

        // Sem internet: de quando é a lista que está aparecendo
        nota.replaceChildren();
        nota.hidden = !(guardada && !navigator.onLine);
        if (!nota.hidden) por(nota, icone('semInternet', 'p'), `Sem internet: lista guardada em ${diaEHora(guardada.guardadaEm)}`);

        if (!guardada) {
            if (buscando) {   // as ordens chegando: blocos cinza no formato dos cartões
                lista.replaceChildren(esqueleto('cartao', 3, 'Buscando a programação...'));
                return;
            }
            lista.replaceChildren(criar('p', 'vazio', navigator.onLine
                ? 'Não consegui buscar a programação agora.'
                : 'Sem internet para buscar a programação.'));
            return;
        }
        if (!ordens.length) {
            lista.replaceChildren(criar('p', 'vazio', 'Nenhuma ordem na sua programação desta semana.'));
            return;
        }
        const mostrar = separadas[filtro];
        if (!mostrar.length) {
            lista.replaceChildren(criar('p', 'vazio', filtro === 'abrir' ? 'Nenhuma ordem para abrir.' : 'Nenhuma ordem aberta ainda.'));
            return;
        }
        const primeiraParaAbrir = abrindo ? mostrar.find(x => x.podeAbrir) : null;
        lista.replaceChildren(...mostrar.map(x => cartaoDaOrdem(x, { abrindo, destaque: x === primeiraParaAbrir })));
    }

    async function atualizar() {
        if (!navigator.onLine) return;
        buscando = true;
        desenhar();
        try {
            await dados.atualizarProgramacao(sessao.cracha);
        } catch (erro) {
            if (dados.programacao(sessao.cracha)) recado('Não consegui atualizar a lista agora. Mostrando a guardada.');
        }
        buscando = false;
        if (lista.isConnected) desenhar();
    }

    desenhar();
    atualizar();
    return null;
}

// Um cartão da lista: sequência, fazenda, operação, talhões e os avisos
function cartaoDaOrdem({ ordem, situacoes, podeAbrir, status }, { abrindo, destaque }) {
    const livres = situacoes.filter(s => s.livre);
    const abertos = situacoes.filter(s => s.fechado);
    const parciais = situacoes.filter(s => s.parcial);    // já abriram uma parte
    const colhendo = situacoes.filter(s => s.colhendo);

    // Os talhões: o que falta abrir; sem nada para abrir, os talhões da ordem e a área programada
    const mostrar = podeAbrir ? livres : situacoes;
    const area = podeAbrir
        ? livres.reduce((soma, s) => soma + s.falta, 0)
        : situacoes.reduce((soma, s) => soma + programadaNoTalhao(s), 0);
    const nomes = mostrar.map(s => s.t.talhao).join(', ');
    const linhaTalhoes = mostrar.length
        ? por(criar('span', 'linha'), `${mostrar.length > 1 ? 'Talhões' : 'Talhão'} ${nomes} · `, podeAbrir ? criar('b', '', hectares(area)) : hectares(area))
        : criar('span', 'linha', 'Sem talhão na ordem');

    const avisos = [];
    if ((ordem.insumos || []).some(x => x.foraDaFaixa)) avisos.push(aviso('ambar', 'alerta', 'Dose fora da faixa'));
    if (abertos.length) {
        const quem = [...new Set(abertos.flatMap(s => String(s.quem).split(', ')))].filter(Boolean).join(', ');
        const texto = !podeAbrir && abertos.length === situacoes.length
            ? `Já aberta${quem ? ' por ' + quem : ''}`
            : `${abertos.length > 1 ? 'Talhões' : 'Talhão'} ${abertos.map(s => s.t.talhao).join(', ')} já ${abertos.length > 1 ? 'abertos' : 'aberto'}${quem ? ' por ' + quem : ''}`;
        avisos.push(aviso('verde', 'certo', texto));
    }
    for (const s of parciais) avisos.push(aviso('azul', 'info', `Talhão ${s.t.talhao}: ${ha(s.aberta)} ha já ${s.aberta === 1 ? 'aberto' : 'abertos'}${s.quem ? ' por ' + s.quem : ''}`));
    if (colhendo.length) {
        avisos.push(aviso('ambar', '', podeAbrir || abertos.length
            ? `${colhendo.length > 1 ? 'Talhões' : 'Talhão'} ${colhendo.map(s => s.t.talhao).join(', ')} em colheita`
            : 'Em colheita: ainda não dá para abrir'));
    }

    const programa = NOME_DO_PROGRAMA[ordem.programa];
    // "FAZENDA SAO FRANCISCO II - 100261": o nome e a F.A (pedido do Kaique, 29/12). A última palavra do nome
    // fica presa ao "- 100261", para a linha nunca começar nem terminar no traço quando o nome é comprido
    const nomeDaFazenda = criar('strong');
    if (ordem.fazenda && ordem.fa) {
        const palavras = String(ordem.fazenda).trim().split(/\s+/);
        const ultima = palavras.pop();
        por(nomeDaFazenda, palavras.length ? palavras.join(' ') + ' ' : null, criar('span', 'sem-quebra', `${ultima} - ${ordem.fa}`));
    } else {
        nomeDaFazenda.textContent = ordem.fazenda || `F.A ${ordem.fa}`;
    }
    const titulo = por(criar('span', 'ordem-titulo'),
        nomeDaFazenda,
        status ? criar('span', `selo ${CLASSE_DO_STATUS[status] || 'cinza'}`, status) : null);

    const classes = ['cartao-ordem'];
    if (!podeAbrir) classes.push('apagado');
    if (destaque) classes.push('destaque');
    const cartao = por(criar('button', classes.join(' ')),
        criar('span', ordem.seq && seqCurta(ordem.seq).length > 3 ? 'seq longa' : 'seq', ordem.seq ? seqCurta(ordem.seq) : '–'),
        por(criar('span', 'textos'),
            titulo,
            criar('span', 'linha', `${programa ? programa + ' · ' : ''}${operacaoECentro(ordem)}`),
            linhaTalhoes,
            avisos.length ? por(criar('span', 'avisos'), ...avisos) : null),
        icone('seta'));
    cartao.type = 'button';
    const vaiAbrir = abrindo && podeAbrir;
    cartao.setAttribute('aria-label', `${ordem.seq ? seqCurta(ordem.seq) + ', ' : ''}${ordem.fazenda ? ordem.fazenda + (ordem.fa ? ', F.A ' + ordem.fa : '') : 'F.A ' + ordem.fa}. ${vaiAbrir ? 'Abrir esta OS' : 'Ver a pré ordem'}`);
    cartao.addEventListener('click', () => {
        if (vaiAbrir) {
            comecar({ programacao: 'SIM', ordem });
            location.hash = '#abrir/onde';
        } else {
            verOrdem(ordem);
            location.hash = '#pre-ordem';
        }
    });
    return cartao;
}

// A área programada de um talhão, limitada pelo tamanho dele no cadastro
function programadaNoTalhao(s) {
    const programada = Number(s.t.area) > 0 ? Number(s.t.area) : s.doTalhao;
    return s.doTalhao > 0 ? Math.min(programada, s.doTalhao) : programada;
}

function aviso(cor, nomeIcone, texto) {
    return por(criar('span', `etiqueta ${cor}`), nomeIcone ? icone(nomeIcone, 'p') : null, texto);
}
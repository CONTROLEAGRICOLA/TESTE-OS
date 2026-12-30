// =============================================================
// telas/minhas-os.js: a aba Minhas OS (o protótipo aprovado pelo Kaique em 22/12)
// =============================================================
// Filtros: Abertas, Em análise, Rejeitadas (junto, as canceladas pelo controle, com o Entendi) e Encerradas.
// A busca procura em todas (número da OS, fazenda, operação). Tocar numa OS abre o detalhe (#os/<código>).
// O filtro pode vir no endereço: #minhas-os/abertas, /analise, /rejeitadas ou /encerradas (os números da Início).
// Período (23/12, o Kaique sentiu falta): o mesmo do app de hoje (todo o período, últimos 7, 30 ou 90 dias,
// ou escolher as datas). Vale a data da última movimentação da OS (abertura, apontamento ou encerramento)
// e, nas solicitações, a data em que foram enviadas. Os números dos filtros contam só o período.
// A janela e as contas do período estão em telas/periodo.js (29/12), que a aba PDFs também usa.
import { criar, por, recado, semAcentos, lerData, rolarDeLado, animar, animacoesLigadas } from '../util.js';
import { icone } from '../icones.js';
import { sessaoAtual } from '../sessao.js';
import * as dados from '../dados.js';
import { montarGrupos, numeroDe } from '../regras.js';
import { cartaoDaOS, cartaoDaSolicitacao, cartaoParaResolver } from './cartoes-os.js';
import { quandoPuxar } from '../puxar.js';
import { esqueleto } from '../esqueleto.js';
import { todoOPeriodo, limitesDoPeriodo, criarBotaoDoPeriodo, desenharBotaoDoPeriodo, escolherPeriodo } from './periodo.js';

const FILTROS = [
    { id: 'abertas', nome: 'Abertas', vazio: 'Nenhuma OS aberta.', mostraNumero: true },
    { id: 'analise', nome: 'Em análise', vazio: 'Nada esperando análise.', mostraNumero: true },
    { id: 'rejeitadas', nome: 'Rejeitadas', vazio: 'Nada para corrigir.', mostraNumero: true },
    { id: 'encerradas', nome: 'Encerradas', vazio: 'Nenhuma OS encerrada.', mostraNumero: false }
];
const DE_CADA_VEZ = 20;   // as encerradas podem ser muitas: mostra de 20 em 20

// O filtro, a busca e o período continuam os mesmos enquanto o app está aberto (voltar do detalhe não perde)
let filtroLembrado = 'abertas';
let buscaLembrada = '';
let periodoLembrado = todoOPeriodo();

export function mostrarMinhasOS(tela, { parametro = '' } = {}) {
    const sessao = sessaoAtual();
    if (!sessao) return null;
    let filtro = FILTROS.some(f => f.id === parametro) ? parametro : filtroLembrado;
    filtroLembrado = filtro;
    let periodo = periodoLembrado;
    let quantas = DE_CADA_VEZ;
    let buscando = false;
    let falhou = false;

    const busca = criar('input', 'caixa-entrada');
    busca.id = 'busca-minhas';
    busca.type = 'search';
    busca.autocomplete = 'off';
    busca.enterKeyHint = 'search';
    busca.placeholder = 'Buscar OS ou fazenda';
    busca.setAttribute('aria-label', 'Buscar OS ou fazenda');
    busca.value = buscaLembrada;
    const filtros = criar('div', 'filtros');
    filtros.setAttribute('role', 'group');
    filtros.setAttribute('aria-label', 'Mostrar as OS');
    const nota = criar('p', 'nota-minhas');
    nota.setAttribute('role', 'status');
    const lista = criar('div', 'corpo-minhas');
    // O período fica na linha do título (verde quando tem um escolhido)
    const botaoPeriodo = criarBotaoDoPeriodo(abrirPeriodo);

    tela.replaceChildren(por(criar('section', 'pagina'),
        por(criar('header', 'topo-minhas'),
            por(criar('div', 'linha-titulo'), criar('h1', '', 'Minhas OS'), botaoPeriodo),
            por(criar('label', 'busca-os'), icone('busca'), busca), filtros),
        nota, lista));
    desenharPeriodo();

    // Os filtros não cabem todos na tela: rolam para o lado (dedo, rodinha do mouse ou arrastando)
    const rolagem = rolarDeLado(filtros);
    busca.addEventListener('input', () => {
        buscaLembrada = busca.value;
        quantas = DE_CADA_VEZ;
        desenhar();
    });
    desenhar();
    mostrarFiltroAtivo();
    buscarPorTras();
    quandoPuxar(tela, atualizarTudo);   // puxar a tela para baixo atualiza tudo (o mesmo do botão do topo da Início)

    const aoMudar = () => { if (lista.isConnected) desenhar(); };
    const aoVoltarInternet = () => { if (lista.isConnected) buscarPorTras(); };
    window.addEventListener('os-atualizadas', aoMudar);   // enviou, cancelou, Entendi, a fila foi...
    window.addEventListener('fila-mudou', aoMudar);
    window.addEventListener('online', aoVoltarInternet);
    window.addEventListener('offline', aoMudar);
    return () => {
        window.removeEventListener('os-atualizadas', aoMudar);
        window.removeEventListener('fila-mudou', aoMudar);
        window.removeEventListener('online', aoVoltarInternet);
        window.removeEventListener('offline', aoMudar);
        rolagem.parar();
    };

    // ---------- Buscar ----------

    // Puxar para atualizar: as listas do app, as OS e a programação, tudo junto (como o botão do topo da Início)
    async function atualizarTudo() {
        if (!navigator.onLine) { recado('Sem internet agora. O que está guardado no celular continua valendo.'); return; }
        const emAndamento = dados.buscaDeOSEmAndamento(sessao.cracha);   // já está buscando as OS: espera a mesma
        const asOS = emAndamento ? emAndamento.then(() => true, () => false) : buscarPorTras(true).then(() => !falhou);
        const [listas, os, programacao] = await Promise.allSettled([dados.atualizarListas(), asOS, dados.atualizarProgramacao(sessao.cracha)]);
        if (!lista.isConnected) return;   // o líder já foi para outra tela
        desenhar();
        const deuCerto = listas.status === 'fulfilled' && os.status === 'fulfilled' && os.value === true && programacao.status === 'fulfilled';
        recado(deuCerto ? 'Tudo atualizado.' : 'Não consegui atualizar tudo agora. Mostrando o que está guardado.');
    }

    // Busca as OS por trás, se a última busca foi há mais de um minuto (a Início acabou de buscar? usa a mesma)
    async function buscarPorTras(forcar = false) {
        if (!navigator.onLine || buscando) return;
        if (!forcar && dados.minhasOSBuscadasHaPouco(sessao.cracha)) return;
        buscando = true;
        falhou = false;
        desenhar();
        try {
            await dados.atualizarMinhasOS(sessao.cracha);
        } catch (erro) {
            falhou = true;
        }
        buscando = false;
        if (lista.isConnected) desenhar();
    }

    // ---------- Desenho ----------

    function grupos() {
        const g = montarGrupos(dados.minhasOS(sessao.cracha), dados.canceladasVistas(sessao.cracha));
        const maisNovo = (a, b) => lerData(b.data) - lerData(a.data);
        // O período: a data da última movimentação (sem data = acabou de ser feita no celular)
        const limites = limitesDoPeriodo(periodo);
        const noPeriodo = item => {
            if (!limites) return true;
            const quando = lerData(item.data) || Date.now();
            return quando >= limites[0] && quando <= limites[1];
        };
        return {
            abertas: g.andamento.filter(noPeriodo),
            analise: g.aguardando.filter(noPeriodo),
            rejeitadas: [...g.rejeitadas, ...g.canceladas].filter(noPeriodo).sort(maisNovo),
            encerradas: g.encerradas.filter(noPeriodo)
        };
    }

    function cartao(idDoFiltro, item) {
        if (idDoFiltro === 'abertas' || idDoFiltro === 'encerradas') return cartaoDaOS(item);
        if (idDoFiltro === 'analise') return cartaoDaSolicitacao(item);
        return cartaoParaResolver(item);
    }

    // O texto em que a busca procura: números da OS, código, fazenda e operação
    function textoDe(idDoFiltro, item) {
        const r = item.abertura || item.registro;
        return semAcentos([numeroDe(r, item.mae), r.codigoTemp, r.fa_codigo, r.descricao_fazenda, r.operacao, r.centro_custo].filter(Boolean).join(' '));
    }

    function desenhar() {
        const g = grupos();
        const termo = semAcentos(busca.value);
        desenharFiltros(g, !!termo);
        desenharNota();
        const temOS = dados.jaTemMinhasOS(sessao.cracha);

        if (!temOS && buscando) {   // as OS chegando: blocos cinza no formato dos cartões
            lista.replaceChildren(esqueleto('cartao', 3, 'Buscando as suas OS...'));
            return;
        }
        if (!temOS) {   // ainda não veio nada do servidor neste celular
            lista.replaceChildren(vazio(buscando ? 'Buscando as suas OS...' : !navigator.onLine
                ? 'As suas OS ainda não estão neste celular. Conecte à internet para buscar.'
                : falhou ? 'Não consegui buscar as suas OS agora.' : 'As suas OS ainda não foram buscadas.', !buscando && navigator.onLine));
            return;
        }

        if (termo) {   // buscando: o que achou em todos os filtros, cada um com o seu título
            const partes = [];
            for (const f of FILTROS) {
                const achados = g[f.id].filter(item => textoDe(f.id, item).includes(termo));
                if (!achados.length) continue;
                partes.push(por(criar('h2', 'rotulo secao-minhas'), `${f.nome} · ${achados.length}`));
                partes.push(...achados.slice(0, DE_CADA_VEZ).map(item => cartao(f.id, item)));
                if (achados.length > DE_CADA_VEZ) partes.push(criar('p', 'nota-minhas', `Mostrando ${DE_CADA_VEZ} de ${achados.length}. Digite mais para achar mais rápido.`));
            }
            lista.replaceChildren(...(partes.length ? partes : [vazio(periodo.id === 'todos' ? 'Nenhuma OS com essa busca.' : 'Nenhuma OS com essa busca nesse período.')]));
            return;
        }

        const itens = g[filtro];
        const f = FILTROS.find(x => x.id === filtro);
        if (!itens.length) { lista.replaceChildren(vazio(periodo.id === 'todos' ? f.vazio : 'Nada nesse período.', false, periodo.id !== 'todos')); return; }
        const partes = itens.slice(0, quantas).map(item => cartao(filtro, item));
        if (itens.length > quantas) {
            const mais = criar('button', 'botao claro mostrar-mais');
            mais.type = 'button';
            mais.textContent = `Mostrar mais (${itens.length - quantas})`;
            mais.addEventListener('click', () => { quantas += DE_CADA_VEZ; desenhar(); });
            partes.push(mais);
        }
        lista.replaceChildren(...partes);
    }

    // Os botões de cima: Abertas 3, Em análise 2, Rejeitadas 1 (vermelho quando tem), Encerradas
    function desenharFiltros(g, buscandoTexto) {
        const temNumeros = dados.jaTemMinhasOS(sessao.cracha);   // nada buscado ainda: sem número (o 0 enganaria)
        filtros.replaceChildren(...FILTROS.map(f => {
            const quantos = g[f.id].length;
            const ativo = f.id === filtro && !buscandoTexto;
            const classes = ['filtro'];
            if (ativo) classes.push('ativo');
            if (f.id === 'rejeitadas' && quantos) classes.push('perigo');
            const botao = criar('button', classes.join(' '));
            botao.type = 'button';
            botao.dataset.filtro = f.id;
            botao.setAttribute('aria-pressed', String(ativo));
            por(botao, f.nome, f.mostraNumero && temNumeros ? [' ', criar('small', '', String(quantos))] : null);
            botao.addEventListener('click', () => {
                const deOnde = FILTROS.findIndex(x => x.id === filtro);
                const praOnde = FILTROS.findIndex(x => x.id === f.id);
                const estavaBuscando = !!busca.value.trim();
                filtro = f.id;
                filtroLembrado = f.id;
                quantas = DE_CADA_VEZ;
                busca.value = '';   // tocou num filtro: sai da busca
                buscaLembrada = '';
                // O endereço acompanha (voltar do detalhe cai no mesmo filtro), sem desenhar a aba de novo
                history.replaceState(history.state, '', '#minhas-os/' + f.id);
                desenhar();
                mostrarFiltroAtivo(true);
                // A lista nova chega do lado do filtro (o de depois vem da direita)
                if (praOnde !== deOnde || estavaBuscando) animar(lista, estavaBuscando || praOnde === deOnde ? 'anima-lista-aparece' : praOnde > deOnde ? 'anima-lista-direita' : 'anima-lista-esquerda');
            });
            return botao;
        }));
        rolagem.atualizar();
    }

    // Os filtros não cabem todos na tela do celular: o ativo fica à vista (ex.: Encerradas, vindo da Início).
    // suave: depois de tocar num filtro, a fileira anda devagar (ao abrir a aba, vai direto)
    function mostrarFiltroAtivo(suave = false) {
        const ativo = filtros.querySelector('.filtro.ativo');
        if (!ativo) return;
        const caixa = filtros.getBoundingClientRect();
        const botao = ativo.getBoundingClientRect();
        let alvo = filtros.scrollLeft;
        if (botao.right > caixa.right - 16) alvo += botao.right - caixa.right + 16;
        else if (botao.left < caixa.left + 16) alvo -= caixa.left + 16 - botao.left;
        if (alvo !== filtros.scrollLeft) filtros.scrollTo({ left: alvo, behavior: suave && animacoesLigadas() ? 'smooth' : 'auto' });
        rolagem.atualizar();
    }

    // Embaixo dos filtros: sem internet, ou a busca não deu certo
    function desenharNota() {
        nota.replaceChildren();
        nota.hidden = true;
        if (!dados.jaTemMinhasOS(sessao.cracha)) return;
        if (!navigator.onLine) {
            por(nota, icone('semInternet', 'p'), 'Sem internet: mostrando o que está guardado no celular.');
            nota.hidden = false;
        } else if (falhou && !buscando) {
            por(nota, icone('alerta', 'p'), 'Não consegui atualizar agora. Mostrando o que está guardado.');
            nota.hidden = false;
        }
    }

    function vazio(texto, comBotao = false, comTodoPeriodo = false) {
        const caixa = por(criar('div', 'vazio-minhas'), criar('p', 'vazio-detalhe', texto));
        if (buscando && !dados.jaTemMinhasOS(sessao.cracha)) {
            const roda = icone('carregando', 'p');
            roda.classList.add('girando');
            caixa.firstChild.prepend(roda, ' ');
        }
        if (comBotao) {
            const deNovo = criar('button', 'botao-texto', 'Buscar agora');
            deNovo.type = 'button';
            deNovo.addEventListener('click', () => buscarPorTras(true));
            caixa.append(deNovo);
        }
        if (comTodoPeriodo) {
            const todos = criar('button', 'botao-texto', 'Ver todo o período');
            todos.type = 'button';
            todos.addEventListener('click', () => mudarPeriodo(todoOPeriodo()));
            caixa.append(todos);
        }
        return caixa;
    }

    // ---------- Período ----------

    function desenharPeriodo() {
        desenharBotaoDoPeriodo(botaoPeriodo, periodo);
    }

    function mudarPeriodo(novo) {
        periodo = novo;
        periodoLembrado = novo;
        quantas = DE_CADA_VEZ;
        desenharPeriodo();
        desenhar();
        animar(lista, 'anima-lista-aparece');
    }

    // A janela do período (telas/periodo.js)
    function abrirPeriodo() {
        escolherPeriodo({
            periodo,
            explicacao: 'Vale a data da última movimentação de cada OS (abertura, apontamento ou encerramento).',
            aoEscolher: mudarPeriodo
        });
    }
}
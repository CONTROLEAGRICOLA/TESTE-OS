// =============================================================
// telas/inicio.js: a tela principal do líder
// =============================================================
// Em cima: o resumo das OS dele (abertas, pendentes, encerradas). Depois: Abrir OS e Apontar.
// Embaixo: a programação da semana, com o status de cada ordem.
// No celular, aberto pelo navegador, um cartão em cima pede para instalar o app (29/12; js/instalar.js).
// Abre na hora com o que está guardado no celular e, por trás, busca o atualizado.
import { criar, por, recado, saudacao, primeiroNome, diaCurto, diaEHora } from '../util.js';
import { icone } from '../icones.js';
import { sessaoAtual } from '../sessao.js';
import * as dados from '../dados.js';
import { montarGrupos, resumoDoLider, ordensDaSemana, statusDaOrdem, quantasParaAbrir, seqCurta } from '../regras.js';
import { verOrdem } from '../abertura.js';
import { quantasNaFila } from '../fila.js';
import { situacaoDaConexao } from '../servidor.js';
import { abrirConta, instalarOApp } from './conta.js';
import { avisoDeInstalar, adiarAvisoDeInstalar } from '../instalar.js';
import { abrirPerguntaDaProgramacao } from './abrir-janela.js';
import { abrirQualOS } from './apontar.js';
import { quantosNovos } from '../avisos.js';
import { quandoPuxar } from '../puxar.js';
import { esqueleto, numeroChegando } from '../esqueleto.js';

const CLASSE_DO_STATUS = { 'Concluído': 'verde', 'Aberto': 'azul', 'Em colheita': 'ambar', 'A abrir': 'cinza' };
const NOME_DO_PROGRAMA = { AEREA: 'AÉREA', FERTIRRIGACAO: 'FERTIRRIGAÇÃO' };
const QUANTAS_NA_INICIO = 5;      // ordens da programação que aparecem aqui (o resto fica no "Ver todas")
const SEGUNDOS_ENTRE_BUSCAS = 60; // voltar para a Início logo em seguida não busca tudo de novo

let ultimaBusca = { cracha: '', quando: 0 };   // a última busca que deu certo (e de quem)

// Saiu (ou o passe venceu): a próxima Início busca tudo de novo, mesmo que seja logo em seguida
export function esquecerUltimaBusca() {
    ultimaBusca = { cracha: '', quando: 0 };
}

export function mostrarInicio(tela, { aoSair }) {
    const sessao = sessaoAtual();
    if (!sessao) return null;

    // ---------- O que não muda ----------
    const conexao = criar('span', 'conexao');
    conexao.setAttribute('role', 'status');

    // Atualizar tudo de uma vez: as listas do app (fazendas, talhões...), as OS e a programação
    const botaoAtualizar = criar('button', 'botao-topo atualizar-tudo');
    botaoAtualizar.type = 'button';
    botaoAtualizar.setAttribute('aria-label', 'Atualizar as listas do app, as suas OS e a programação');
    botaoAtualizar.title = 'Atualizar';
    botaoAtualizar.append(icone('atualizar'));
    botaoAtualizar.addEventListener('click', () => atualizarTudo());

    const botaoConta = criar('button', 'botao-topo');
    botaoConta.type = 'button';
    botaoConta.setAttribute('aria-label', 'Sua conta');
    botaoConta.append(icone('pessoa'));
    botaoConta.addEventListener('click', () => abrirConta({ aoSair }));

    const botaoAvisos = criar('button', 'botao-topo');
    botaoAvisos.type = 'button';
    const contaAvisos = criar('span', 'contador');
    por(botaoAvisos, icone('sino'), contaAvisos);
    botaoAvisos.addEventListener('click', () => { location.hash = '#avisos'; });

    // O selo Online / Sem internet fica na linha do "Bom dia" (no topo, ao lado dos botões, o nome ficava cortado)
    // O título da tela para o leitor de tela é "Boa tarde, Nome" (29/12: era só o nome); o "Boa tarde," de cima é só visual
    const ola = criar('p', 'ola', `${saudacao()},`);
    ola.setAttribute('aria-hidden', 'true');
    const titulo = por(criar('h1'), criar('span', 'so-leitor', `${saudacao()}, `), primeiroNome(sessao.nomeCurto));
    const topo = por(criar('header', 'topo-inicio'),
        por(criar('div', 'quem'), por(criar('div', 'linha-ola'), ola, conexao), titulo),
        botaoAtualizar, botaoConta, botaoAvisos);

    const resumo = criar('section', 'resumo');
    resumo.setAttribute('aria-label', 'Resumo das suas OS');
    // Cada número leva para a aba Minhas OS já no filtro dele (Pendentes: as rejeitadas, se tiver; se não, em análise)
    const numeros = {};
    const links = {};
    for (const [chave, rotulo, cor, filtro] of [['abertas', 'Abertas', 'verde', 'abertas'], ['pendentes', 'Pendentes', 'ambar', 'analise'], ['encerradas', 'Encerradas', '', 'encerradas']]) {
        const numero = criar('b', cor, '–');
        numeros[chave] = numero;
        const link = por(criar('a'), numero, criar('span', '', rotulo));
        link.href = '#minhas-os/' + filtro;
        link.dataset.resumo = chave;
        links[chave] = link;
        resumo.append(link);
    }

    // OS guardadas no celular (sem sinal) esperando para ir
    const notaFila = criar('p', 'nota-fila');
    notaFila.setAttribute('role', 'status');

    const abrir = atalho('Abrir OS', 'mais', true, abrirPerguntaDaProgramacao);
    const apontar = atalho('Apontar', 'cronometro', false, abrirQualOS);
    const atalhos = por(criar('div', 'atalhos'), abrir.botao, apontar.botao);

    const programacao = criar('section', 'cartao programacao');
    programacao.setAttribute('aria-label', 'Programação da semana');

    // Instale o app (29/12): o cartão fica em cima de tudo, até instalar ("Agora não" esconde até fechar o app)
    const lugarDoAviso = criar('div', 'lugar-instalar');

    tela.replaceChildren(por(criar('section', 'pagina'), topo, por(criar('div', 'corpo-inicio'), lugarDoAviso, resumo, notaFila, atalhos, programacao)));

    // ---------- O que muda ----------
    let buscando = false;
    let falhou = false;
    const buscouAgora = () => ultimaBusca.cracha === sessao.cracha && Date.now() - ultimaBusca.quando < SEGUNDOS_ENTRE_BUSCAS * 1000;
    // Só deixa de buscar se o que foi buscado ainda está guardado (o Sair apaga as OS e a programação do líder)
    const temTudoGuardado = () => dados.jaTemMinhasOS(sessao.cracha) && !!dados.programacao(sessao.cracha);

    // Online, Sem sinal (tem rede, mas o servidor não respondeu no último pedido) ou Sem internet
    function desenharConexao() {
        const situacao = situacaoDaConexao();
        conexao.textContent = situacao === 'online' ? 'Online' : situacao === 'sem-sinal' ? 'Sem sinal' : 'Sem internet';
        conexao.classList.toggle('fora', situacao !== 'online');
        conexao.title = situacao === 'sem-sinal' ? 'O celular está na rede, mas o servidor não respondeu. O que não for, fica guardado e vai sozinho.' : '';
    }

    function desenhar() {
        const fazendas = dados.listas().fazendas;
        const grupos = montarGrupos(dados.minhasOS(sessao.cracha), dados.canceladasVistas(sessao.cracha));
        const numerosDoLider = resumoDoLider(grupos);
        const temOS = dados.jaTemMinhasOS(sessao.cracha);   // nunca buscou: mostra "–" em vez de 0

        for (const chave of ['abertas', 'pendentes', 'encerradas']) {
            if (temOS) numeros[chave].textContent = numerosDoLider[chave];
            else if (buscando) numeros[chave].replaceChildren(numeroChegando());   // chegando: bloco cinza no lugar do número
            else numeros[chave].textContent = '–';
        }

        const naFila = quantasNaFila(sessao.cracha);
        notaFila.hidden = !naFila;
        notaFila.replaceChildren();
        if (naFila) por(notaFila, icone('semInternet', 'p'), `${naFila} ${naFila === 1 ? 'OS guardada' : 'OS guardadas'} no celular · ${naFila === 1 ? 'vai sozinha' : 'vão sozinhas'} quando a internet voltar`);

        // O sino: o que está para resolver (rejeitada e cancelada pelo controle) + os avisos que ele ainda não viu
        const corrigir = numerosDoLider.paraCorrigir;
        const novos = quantosNovos(sessao.cracha);
        const noSino = corrigir + novos;
        contaAvisos.textContent = noSino ? String(noSino) : '';
        contaAvisos.hidden = !noSino;
        const noSinoTexto = [corrigir ? `${corrigir} para resolver` : '', novos ? `${novos} ${novos === 1 ? 'novo' : 'novos'}` : ''].filter(Boolean);
        botaoAvisos.setAttribute('aria-label', noSinoTexto.length ? `Avisos: ${noSinoTexto.join(', ')}` : 'Avisos');
        links.pendentes.href = corrigir ? '#minhas-os/rejeitadas' : '#minhas-os/analise';

        const guardada = dados.programacao(sessao.cracha);
        const ordens = guardada ? ordensDaSemana(guardada.dados) : [];
        abrir.sub.textContent = guardada ? `${quantasParaAbrir(ordens, fazendas)} para abrir` : 'Da programação ou fora';
        const abertas = numerosDoLider.abertas;
        apontar.sub.textContent = temOS ? `${abertas} ${abertas === 1 ? 'OS aberta' : 'OS abertas'}` : 'Suas OS abertas';

        desenharProgramacao(programacao, guardada, ordens, fazendas, grupos, { buscando, falhou, aoTentarDeNovo: () => atualizar(true) });
    }

    // Busca as OS e a programação. Devolve true se deu certo. Se já está buscando, espera a mesma busca.
    // avisar: false = quem chamou dá o recado (o botão Atualizar)
    let buscaAtual = null;
    function atualizar(forcar = false, { avisar = true } = {}) {
        if (!navigator.onLine) return Promise.resolve(false);
        if (buscaAtual) return buscaAtual;
        if (!forcar && buscouAgora() && temTudoGuardado()) return Promise.resolve(true);
        buscaAtual = (async () => {
            buscando = true;
            falhou = false;
            desenhar();
            const [os, prog] = await Promise.allSettled([dados.atualizarMinhasOS(sessao.cracha), dados.atualizarProgramacao(sessao.cracha)]);
            buscando = false;
            buscaAtual = null;
            falhou = os.status === 'rejected' || prog.status === 'rejected';
            if (!falhou) ultimaBusca = { cracha: sessao.cracha, quando: Date.now() };
            if (!programacao.isConnected) return !falhou;   // o líder já foi para outra tela
            if (avisar && falhou && (dados.minhasOS(sessao.cracha).length || dados.programacao(sessao.cracha))) {
                recado('Não consegui atualizar agora. Mostrando o que está guardado.');
            }
            desenhar();
            return !falhou;
        })();
        return buscaAtual;
    }

    // O botão Atualizar do topo: as listas do app, as OS e a programação, tudo junto
    let atualizandoTudo = false;
    async function atualizarTudo() {
        if (atualizandoTudo) return;
        if (!navigator.onLine) { recado('Sem internet agora. O que está guardado no celular continua valendo.'); return; }
        atualizandoTudo = true;
        desenharBotaoAtualizar();
        const [listas, resto] = await Promise.allSettled([dados.atualizarListas(), atualizar(true, { avisar: false })]);
        atualizandoTudo = false;
        if (!botaoAtualizar.isConnected) return;   // o líder já foi para outra tela
        desenharBotaoAtualizar();
        desenhar();
        const deuCerto = listas.status === 'fulfilled' && resto.status === 'fulfilled' && resto.value === true;
        recado(deuCerto ? 'Tudo atualizado.' : 'Não consegui atualizar tudo agora. Mostrando o que está guardado.');
    }

    function desenharBotaoAtualizar() {
        botaoAtualizar.disabled = atualizandoTudo;
        botaoAtualizar.setAttribute('aria-busy', String(atualizandoTudo));
        botaoAtualizar.firstChild.classList.toggle('girando', atualizandoTudo);
    }

    // O cartão "Instale o app": Android = o navegador pergunta; iPhone = o passo a passo do Safari
    function desenharAvisoDeInstalar() {
        const modo = avisoDeInstalar();
        lugarDoAviso.hidden = !modo;
        if (!modo) { lugarDoAviso.replaceChildren(); return; }
        const iPhone = modo === 'como-instalar';
        const principal = criar('button', 'botao verde pequeno', iPhone ? 'Como instalar' : 'Instalar');
        principal.type = 'button';
        principal.addEventListener('click', instalarOApp);
        const depois = criar('button', 'botao-texto', 'Agora não');
        depois.type = 'button';
        depois.addEventListener('click', adiarAvisoDeInstalar);
        const cartao = por(criar('section', 'cartao cartao-notificacoes cartao-instalar'),
            por(criar('span', 'aviso-icone verde'), icone('baixar')),
            por(criar('span', 'aviso-corpo'),
                criar('strong', '', iPhone ? 'Instale o app no iPhone' : 'Instale o app no celular'),
                criar('span', 'aviso-texto', iPhone
                    ? 'No iPhone, os avisos no celular só chegam com o app instalado na tela de início.'
                    : 'Ele fica na tela de início, como um aplicativo: abre direto, em tela cheia.'),
                por(criar('span', 'botoes-instalar'), principal, depois)));
        cartao.setAttribute('aria-label', 'Instalar o app');
        lugarDoAviso.replaceChildren(cartao);
    }

    const aoMudarConexao = () => { desenharConexao(); if (navigator.onLine) atualizar(true); };
    const aoAtualizarListas = () => { if (programacao.isConnected) desenhar(); };
    window.addEventListener('online', aoMudarConexao);
    window.addEventListener('offline', aoMudarConexao);
    window.addEventListener('conexao-mudou', desenharConexao);   // um pedido falhou por falta de sinal (ou voltou a dar certo)
    window.addEventListener('listas-atualizadas', aoAtualizarListas);
    window.addEventListener('os-atualizadas', aoAtualizarListas);   // enviou uma OS (ou a fila): chegou o atualizado
    window.addEventListener('fila-mudou', aoAtualizarListas);
    window.addEventListener('avisos-mudaram', aoAtualizarListas);   // aviso novo (ou já visto): o número do sino muda
    window.addEventListener('aviso-de-instalar', desenharAvisoDeInstalar);   // o navegador avisou, instalou ou "Agora não"

    desenharAvisoDeInstalar();
    desenharConexao();
    desenhar();
    atualizar();
    quandoPuxar(tela, atualizarTudo);   // puxar a tela para baixo faz o mesmo que o botão de atualizar

    // Quando sair desta tela, para de ouvir a internet e as listas
    return () => {
        window.removeEventListener('online', aoMudarConexao);
        window.removeEventListener('offline', aoMudarConexao);
        window.removeEventListener('conexao-mudou', desenharConexao);
        window.removeEventListener('listas-atualizadas', aoAtualizarListas);
        window.removeEventListener('os-atualizadas', aoAtualizarListas);
        window.removeEventListener('fila-mudou', aoAtualizarListas);
        window.removeEventListener('avisos-mudaram', aoAtualizarListas);
        window.removeEventListener('aviso-de-instalar', desenharAvisoDeInstalar);
    };
}

// Botão grande do meio (Abrir OS ou Apontar)
function atalho(titulo, nomeIcone, verde, aoTocar) {
    const botao = criar('button', verde ? 'atalho verde' : 'atalho');
    botao.type = 'button';
    const sub = criar('small', '', '');
    por(botao, por(criar('span', 'simbolo'), icone(nomeIcone)), por(criar('span'), criar('strong', '', titulo), sub));
    botao.addEventListener('click', aoTocar);
    return { botao, sub };
}

// O cartão da programação da semana
function desenharProgramacao(caixa, guardada, ordens, fazendas, grupos, { buscando, falhou, aoTentarDeNovo }) {
    const quando = criar('span', 'quando');
    const enviadaEm = guardada && guardada.dados && guardada.dados.enviadaEm;
    if (enviadaEm && diaCurto(enviadaEm)) quando.textContent = `enviada ${diaCurto(enviadaEm)}`;
    const cabeca = por(criar('div', 'cabeca'), criar('h2', 'rotulo', 'Programação da semana'), quando);
    const partes = [cabeca];

    if (!guardada && buscando) {
        partes.push(esqueleto('ordem', 3, 'Buscando a programação...'));   // as linhas chegando: blocos cinza no lugar delas
    } else if (!guardada) {
        const vazio = criar('p', 'vazio');
        partes.push(vazio);
        if (!navigator.onLine) {
            vazio.textContent = 'Sem internet para buscar a programação.';
        } else {
            vazio.textContent = falhou ? 'Não consegui buscar a programação agora.' : 'A programação ainda não foi buscada.';
            const deNovo = criar('button', 'botao-texto', falhou ? 'Tentar de novo' : 'Buscar agora');
            deNovo.type = 'button';
            deNovo.addEventListener('click', aoTentarDeNovo);
            partes.push(deNovo);
        }
    } else if (!ordens.length) {
        partes.push(criar('p', 'vazio', 'Nenhuma ordem na sua programação desta semana.'));
    } else {
        ordens.slice(0, QUANTAS_NA_INICIO).forEach((ordem, i) => partes.push(linhaDaOrdem(ordem, statusDaOrdem(ordem, fazendas, grupos), i === 0)));
        const verTodas = criar('button', 'ver-todas');
        verTodas.type = 'button';
        por(verTodas, ordens.length > QUANTAS_NA_INICIO ? `Ver todas (${ordens.length})` : 'Ver todas', icone('seta', 'p'));
        verTodas.addEventListener('click', () => { location.hash = '#programacao'; });
        partes.push(verTodas);
    }

    // Sem internet (ou o servidor não respondeu): avisa de quando é a programação que está aparecendo
    if (guardada && (!navigator.onLine || falhou)) {
        partes.push(por(criar('p', 'nota'), icone('semInternet', 'p'), `Guardada em ${diaEHora(guardada.guardadaEm)}`));
    }
    caixa.replaceChildren(...partes);
}

// Uma linha da programação: sequência, fazenda, status com a operação e a seta do detalhe.
// 29/12: o status foi para a linha de baixo (o nome da fazenda ganha a linha inteira) e o "⋯" virou a seta,
// a mesma da lista do Abrir OS (a linha toda abre o detalhe; o "⋯" parecia um menu de opções)
function linhaDaOrdem(ordem, status, primeira) {
    const linha = criar('button', primeira ? 'ordem primeira' : 'ordem');
    linha.type = 'button';
    const seq = ordem.seq ? seqCurta(ordem.seq) : '–';
    linha.setAttribute('aria-label', `${ordem.seq ? seq + ', ' : ''}${ordem.fazenda}, ${status}. Ver detalhes`);

    const selo = criar('span', `selo ${CLASSE_DO_STATUS[status] || 'cinza'}`, status);
    const programa = NOME_DO_PROGRAMA[ordem.programa] ? `${NOME_DO_PROGRAMA[ordem.programa]} · ` : '';
    por(linha,
        criar('span', seq.length > 3 ? 'seq longa' : 'seq', seq),
        por(criar('span', 'textos'),
            criar('strong', '', ordem.fazenda || `F.A ${ordem.fa}`),
            por(criar('span', 'linha2'), selo, criar('span', 'op', `${programa}${ordem.operacao || ''} ${ordem.descricao || ''}`.trim()))),
        por(criar('span', 'seta-ordem'), icone('seta')));
    linha.addEventListener('click', () => {
        verOrdem(ordem);
        location.hash = '#pre-ordem';
    });
    return linha;
}
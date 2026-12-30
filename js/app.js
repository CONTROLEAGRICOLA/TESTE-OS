// =============================================================
// app.js: liga o app, monta o menu de baixo e troca de tela
// =============================================================
// As telas ficam no endereço depois do "#": #inicio, #minhas-os, #relatorios, #calda,
// as do Abrir OS (#abrir/lista, #abrir/onde, #abrir/operacao, #abrir/enviar, #pre-ordem, #programacao),
// a do Apontar (#apontar), o detalhe de uma OS (#os/<código>) e a do sino (#avisos).
// A aba Minhas OS pode vir com o filtro: #minhas-os/abertas, /analise, /rejeitadas ou /encerradas.
// Assim o botão "voltar" do celular volta para a tela anterior.
import { criar, por, recado, comecarHistorico, aoTrocarDeTela, lembrarAba, profundidadeAtual, animacoesLigadas, animar, pintarBarra, vibrar } from './util.js';
import { icone } from './icones.js';
import { deveEntrarSozinho, sessaoAtual } from './sessao.js';
import { atualizarListas, atualizarDepoisDeEnviar } from './dados.js';
import { descartarRascunho, pegarComprovante } from './abertura.js';
import * as apontamento from './apontamento.js';
import { enviarFila } from './fila.js';
import { filaGuardada, gravarFila } from './guardado.js';
import { situacaoDaConexao, URL_SERVIDOR, registrarAuditoria } from './servidor.js';
import * as fundo from './fundo.js';
import * as notificacoes from './notificacoes.js';
import { ligarDeslizar } from './deslizar.js';
import { ligarPuxar, esquecerPuxar, adotarPuxar } from './puxar.js';
import { talvezMostrarDica, esconderDica, dicaVista } from './dica.js';
import { abrirPerguntaDaProgramacao } from './telas/abrir-janela.js';
import { abrirJanela } from './janela.js';
import { mostrarLogin } from './telas/login.js';
import { mostrarInicio, esquecerUltimaBusca } from './telas/inicio.js';
import { mostrarEmBreve } from './telas/em-breve.js';
import { mostrarListaDaProgramacao } from './telas/abrir-lista.js';
import { mostrarOnde } from './telas/abrir-onde.js';
import { mostrarPreOrdem } from './telas/pre-ordem.js';
import { mostrarOperacao } from './telas/abrir-operacao.js';
import { mostrarEnviar } from './telas/abrir-enviar.js';
import { mostrarComprovante } from './telas/comprovante.js';
import { mostrarApontar, abrirQualOS } from './telas/apontar.js';
import { mostrarMinhasOS } from './telas/minhas-os.js';
import { mostrarDetalhe } from './telas/detalhe-os.js';
import { mostrarAvisos } from './telas/sino.js';
import { mostrarRelatorios, atualizarRelatorios, numeroGuardado } from './telas/relatorios.js';
import { desenharFaixa } from './telas/ver-como.js';
import './instalar.js';   // guarda o aviso "pode instalar" do navegador (ele chega logo depois de abrir)
import './toque.js';      // o botão responde no instante em que o dedo encosta (29/12)

// As abas do menu de baixo (22/12: "Calda pronta" entrou no lugar de "Perfil")
const ABAS = [
    { id: 'inicio', nome: 'Início', icone: 'casa', mostrar: mostrarInicio },
    { id: 'minhas-os', nome: 'Minhas OS', icone: 'prancheta', mostrar: mostrarMinhasOS },
    { id: 'relatorios', nome: 'PDFs', icone: 'relatorio', mostrar: mostrarRelatorios },   // parte 6 (29/12): PDFs das OS e relatórios
    { id: 'calda', nome: 'Calda pronta', icone: 'gota', mostrar: tela => mostrarEmBreve(tela, { titulo: 'Calda pronta' }) }
];

// As telas cheias (sem o menu de baixo): o Abrir OS, o detalhe da pré ordem, o Apontar, o sino e o detalhe da OS
const TELAS_CHEIAS = {
    'abrir/lista': tela => mostrarListaDaProgramacao(tela, { modo: 'abrir' }),
    'abrir/onde': mostrarOnde,
    'abrir/operacao': mostrarOperacao,
    'abrir/enviar': mostrarEnviar,
    'pre-ordem': mostrarPreOrdem,
    'programacao': tela => mostrarListaDaProgramacao(tela, { modo: 'ver' }),
    'apontar': mostrarApontar,
    'avisos': mostrarAvisos
};

// A tela cheia do endereço (o detalhe da OS leva o código: #os/23122026-112856), ou null se for uma aba
function telaCheiaDe(id) {
    if (TELAS_CHEIAS[id]) return TELAS_CHEIAS[id];
    if (id.startsWith('os/') && id.length > 3) {
        let codigo = id.slice(3);
        try { codigo = decodeURIComponent(codigo); } catch (erro) { /* fica como veio */ }
        return tela => mostrarDetalhe(tela, codigo);
    }
    return null;
}
// Enquanto o líder está nestas telas, a OS que ele está abrindo continua guardada
const TELAS_DA_ABERTURA = ['abrir/lista', 'abrir/onde', 'abrir/operacao', 'abrir/enviar', 'pre-ordem'];

const app = document.querySelector('.app');
const tela = document.getElementById('tela');
const menu = document.getElementById('menu');

// Cara de aplicativo (29/12): no celular, segurar o dedo num botão, cartão, link ou imagem não abre
// o menu do navegador ("abrir em nova guia", "copiar link"...). Nos campos continua (para colar).
// No computador, o botão direito do mouse continua normal.
document.addEventListener('contextmenu', evento => {
    const doDedo = evento.pointerType ? evento.pointerType !== 'mouse' : matchMedia('(hover: none)').matches;
    if (!doDedo) return;
    if (evento.target instanceof Element && evento.target.closest('input, textarea')) return;
    evento.preventDefault();
});
// O iPhone só mostra o "afundar" do toque (o :active do CSS) se a página escuta o toque
// (29/12: o js/toque.js também marca o botão na hora, com a classe "apertado")
document.addEventListener('touchstart', () => {}, { passive: true });

let logado = deveEntrarSozinho();
let recadoDoLogin = '';
let pararTela = null;   // a tela que está aberta pode deixar uma função para "desligar" quando sair
let idNaTela = '';      // o endereço da tela que está desenhada ('login' quando ninguém entrou)

// O bolso da aba escolhida, com a cor do corpo do app (Kaique, 23/12): fica atrás das abas e desliza até a nova
const marcador = criar('span', 'marcador-aba');

function montarMenu() {
    marcador.setAttribute('aria-hidden', 'true');
    marcador.append(criar('span', 'bolso'));
    menu.append(marcador);   // primeiro o bolso, depois as abas: as abas ficam por cima dele
    for (const aba of ABAS) {
        const numero = criar('span', 'numero-aba');   // quantos relatórios novos (só na aba Relatórios)
        numero.hidden = true;
        const link = por(criar('a', 'aba'), por(criar('span', 'icone-aba'), icone(aba.icone), numero), criar('span', '', aba.nome));
        link.href = '#' + aba.id;
        link.dataset.aba = aba.id;
        menu.append(link);
    }
    // Só depois de o app aparecer o bolso passa a deslizar (para não "andar" ao abrir o app)
    requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.add('pronto')));
}

// O nome da aba fica verde (aria-current). Ao soltar o dedo no deslizar já fica (30/12), o bolso vem junto com a tela.
function marcarNome(id) {
    for (const link of menu.querySelectorAll('.aba')) {
        if (link.dataset.aba === id) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }
}

function marcarAba(id) {
    marcarNome(id);
    // O bolso vai para a aba (se o dedo trouxe ele até aqui, já está no lugar: não anda de novo)
    menu.style.setProperty('--aba', String(Math.max(0, ABAS.findIndex(a => a.id === id))));
    menu.style.setProperty('--arrasto', '0');
    marcador.style.transition = '';
}

// O número da aba do endereço (0 = Início), ou -1 se é uma tela cheia
function numeroDaAba(id) {
    if (!id || id === 'login' || telaCheiaDe(id)) return -1;
    return ABAS.findIndex(a => a.id === id.split('/')[0]);
}

// Para que lado a tela nova entra (as animações do CSS: html[data-transicao])
//   esquerda/direita: troca de aba (a de depois vem da direita); frente: entrou numa tela;
//   voltar: voltou; troca: o resto (só aparece)
function direcaoDaTroca(de, para, antes, depois) {
    if (!logado || !de || de === 'login') return 'troca';
    const a = numeroDaAba(de);
    const b = numeroDaAba(para);
    if (a >= 0 && b >= 0) return a === b ? 'troca' : (b > a ? 'esquerda' : 'direita');
    if (depois > antes) return 'frente';
    if (depois < antes) return 'voltar';
    return 'troca';
}

// Troca de tela com animação: a velha sai enquanto a nova entra (View Transitions do navegador).
// Navegador sem isso: só a nova entra. Celular pedindo menos movimento: sem animação.
let ultimaTransicao = 0;
function trocarDeTela(direcao) {
    if (direcao === 'nenhuma' || !animacoesLigadas()) { desenhar(); return; }
    if (typeof document.startViewTransition === 'function') {
        const raiz = document.documentElement;
        const minha = ++ultimaTransicao;
        raiz.dataset.transicao = direcao;
        let transicao;
        try {
            transicao = document.startViewTransition(() => desenhar());
        } catch (erro) {
            delete raiz.dataset.transicao;
            desenhar();
            return;
        }
        transicao.updateCallbackDone.catch(erro => console.error(erro));
        transicao.ready.catch(() => { });   // outra troca começou antes: esta só pula a animação
        transicao.finished.catch(() => { }).finally(() => { if (ultimaTransicao === minha) delete raiz.dataset.transicao; });
        return;
    }
    desenhar();
    animar(tela.firstElementChild, `anima-entra-${direcao}`);
}

// A aba que chegou pelo dedo (30/12): já desenhada na prévia, vira a tela sem desenhar de novo
let previaParaAdotar = null;   // { id, caixa, parar }

// Desenha a tela certa: o login (se ninguém entrou) ou a aba do endereço
function desenhar() {
    const previa = previaParaAdotar;
    previaParaAdotar = null;
    if (pararTela) { pararTela(); pararTela = null; }
    esquecerPuxar();                                     // a tela nova diz se atualiza puxando
    deslizar.cancelar();                                 // um gesto pela metade não fica
    tela.classList.remove('deslizando');
    document.getElementById('recado').hidden = true;   // recado da tela anterior não fica na nova
    desenharFaixa(logado);                               // modo administrador: a faixa vermelha (ou nenhuma)

    // A prévia só vira a tela se é mesmo a aba do endereço (e ainda está na tela). Se não, desliga ela.
    const id = location.hash.replace('#', '') || 'inicio';
    const adotar = logado && previa && previa.id === id && previa.caixa.parentNode === tela ? previa : null;
    if (previa && !adotar) {
        if (previa.parar) { try { previa.parar(); } catch (erro) { console.error(erro); } }
        previa.caixa.remove();
    }

    if (!logado) {
        menu.hidden = true;
        app.classList.remove('com-menu');
        document.body.classList.remove('tela-cheia');
        pintarBarra();
        esconderDica();
        mostrarLogin(tela, { aoEntrar, recadoInicial: recadoDoLogin });
        recadoDoLogin = '';
        idNaTela = 'login';
        return;
    }

    idNaTela = id;
    if (!TELAS_DA_ABERTURA.includes(id)) descartarRascunho();   // saiu do Abrir OS: a abertura pela metade não fica
    if (id !== 'apontar') apontamento.descartar();              // saiu do Apontar: o apontamento pela metade também não
    window.scrollTo(0, 0);

    const telaCheia = telaCheiaDe(id);
    menu.hidden = !!telaCheia;
    app.classList.toggle('com-menu', !telaCheia);
    document.body.classList.toggle('tela-cheia', !!telaCheia);
    pintarBarra();   // a barra de cima do celular com a cor do topo da tela
    if (telaCheia) {
        esconderDica();
        pararTela = telaCheia(tela) || null;
    } else {
        const [idDaAba, ...resto] = id.split('/');   // "minhas-os/rejeitadas" → a aba e o filtro
        const aba = ABAS.find(a => a.id === idDaAba) || ABAS[0];
        marcarAba(aba.id);
        lembrarAba();   // depois de enviar uma OS, o app volta para cá
        if (adotar) {
            deslizar.adotar(adotar.caixa);   // a página velha sai; a prévia (já no lugar) fica como a tela
            adotarPuxar(adotar.caixa);       // o puxar para atualizar da aba nova passa a valer
            pararTela = adotar.parar || null;
        } else {
            pararTela = aba.mostrar(tela, { aoSair, parametro: resto.join('/') }) || null;
        }
        const comprovante = pegarComprovante();   // acabou de enviar: o comprovante, com o botão do WhatsApp
        if (comprovante) mostrarComprovante(comprovante);
        if (atalhoPendente && aba.id === 'inicio') abrirAtalho();
        talvezMostrarDica();
    }
    tela.focus({ preventScroll: true });
}

// Baixa as listas do app por trás (fazendas, talhões, insumos...). A Início redesenha quando chegam.
function baixarListasPorTras() {
    if (!navigator.onLine) return;
    atualizarListas()
        .then(() => window.dispatchEvent(new CustomEvent('listas-atualizadas')))
        .catch(() => { /* sem sucesso: fica a lista que já estava no celular */ });
}

// Manda as OS que ficaram guardadas no celular (sem sinal). O que o servidor recusar de vez, avisa.
// Uma vez de cada: se já está mandando, não manda de novo (nem repete o recado).
let mandando = false;
async function mandarFila() {
    if (!logado || !navigator.onLine || mandando) return;
    mandando = true;
    try {
        const { enviadas, recusadas } = await enviarFila();
        const sessao = sessaoAtual();
        if ((enviadas || recusadas.length) && sessao) atualizarDepoisDeEnviar(sessao.cracha);
        if (enviadas) recado(`${enviadas} ${enviadas === 1 ? 'OS guardada no celular foi enviada' : 'OS guardadas no celular foram enviadas'} para análise.`);
        if (recusadas.length) avisarRecusadas(recusadas);
    } finally {
        mandando = false;
    }
}

// A fila tenta de novo sozinha. Com sinal fraco o navegador nunca avisa que "a internet voltou"
// (o celular continua ligado na rede), então não dá para esperar só por esse aviso:
// tenta a cada minuto enquanto tiver OS guardada, quando o líder volta para o app
// e quando o servidor volta a responder.
const UM_MINUTO = 60 * 1000;
function tentarFila() {
    if (logado && navigator.onLine && filaGuardada().length) mandarFila();
}
setInterval(tentarFila, UM_MINUTO);
window.addEventListener('conexao-mudou', () => { if (situacaoDaConexao() === 'online') tentarFila(); });

// ---------- Com o app fechado (Android) ----------
// Quando o líder sai do app com OS guardada, o celular manda sozinho quando a conexão voltar
// (js/fundo.js e o fim do sw.js). O sw.js lê uma cópia da fila e do passe.

// Copia a fila e o passe para o sw.js. Sem login, vai sem passe (e o sw.js não manda nada).
function espelharFila() {
    const sessao = logado ? sessaoAtual() : null;
    return fundo.espelhar({ fila: filaGuardada(), passe: sessao ? sessao.passe : null, url: URL_SERVIDOR });
}
window.addEventListener('fila-mudou', espelharFila);

// Saiu do app (outra tela, bloqueou o celular, fechou): se tem OS guardada, pede o envio pelo celular
// (primeiro termina a cópia, para o sw.js não acordar com a fila antiga)
function aoSairDoApp() {
    if (!logado || !filaGuardada().length) return;
    espelharFila().then(() => fundo.pedirEnvioPeloFundo());
}

// O que o sw.js mandou com o app fechado: tira da fila daqui e avisa o líder (uma vez só)
async function conferirOQueFoiPeloFundo() {
    const { enviadas, recusadas } = await fundo.pegarResultados();
    if (!enviadas.length && !recusadas.length) return;
    const fila = filaGuardada();
    const tirar = new Set([...enviadas, ...recusadas.map(r => r.codigoTemp)]);
    const foram = fila.filter(item => enviadas.includes(item.codigoTemp)).length;
    // O que o administrador guardou no nome de um líder e foi com o app fechado: a linha de auditoria vai agora
    fila.filter(item => enviadas.includes(item.codigoTemp) && item.admin_cracha).forEach(item => registrarAuditoria({ ...item, action: item.action || 'salvar_os' }));
    const recusadasAqui = recusadas.filter(r => fila.some(item => item.codigoTemp === r.codigoTemp)).map(r => r.texto);
    if (fila.some(item => tirar.has(item.codigoTemp))) {
        gravarFila(fila.filter(item => !tirar.has(item.codigoTemp)));
        window.dispatchEvent(new CustomEvent('fila-mudou'));
    }
    const sessao = sessaoAtual();
    if ((foram || recusadasAqui.length) && sessao) atualizarDepoisDeEnviar(sessao.cracha);
    if (foram) recado(`${foram} ${foram === 1 ? 'OS guardada no celular foi enviada' : 'OS guardadas no celular foram enviadas'} para análise enquanto o app estava fechado.`);
    if (recusadasAqui.length) avisarRecusadas(recusadasAqui);
}

// Voltou para o app: confere o que foi com ele fechado e tenta o resto. Saiu: pede o envio pelo celular.
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') conferirOQueFoiPeloFundo().finally(tentarFila);
    else aoSairDoApp();
});
window.addEventListener('pagehide', aoSairDoApp);

// Recados do sw.js: "o app está na tela, manda você", "mandei com o app em segundo plano",
// "chegou uma notificação" (busca as OS e os relatórios de novo: o sino, as listas e o número da aba ficam em dia) e
// "tocaram na notificação" (abre o sino, ou a aba Relatórios quando é "Seu relatório chegou")
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', evento => {
        const tipo = evento.data && evento.data.tipo;
        if (tipo === 'tentar-fila') tentarFila();
        if (tipo === 'fundo-enviou' && document.visibilityState === 'visible') conferirOQueFoiPeloFundo();
        if (tipo === 'push-chegou') atualizarPorCausaDoAviso();
        if (tipo === 'abrir-avisos' && logado) {
            const destino = evento.data.tela === 'relatorios' ? '#relatorios' : '#avisos';   // o relatório abre a aba Relatórios
            if (location.hash !== destino) location.hash = destino;
        }
    });
}

// Chegou uma notificação com o app aberto: busca as OS e a programação de novo (uma vez a cada 10 segundos)
let ultimaPorAviso = 0;
function atualizarPorCausaDoAviso() {
    const sessao = logado ? sessaoAtual() : null;
    if (!sessao || !navigator.onLine || Date.now() - ultimaPorAviso < 10000) return;
    ultimaPorAviso = Date.now();
    atualizarDepoisDeEnviar(sessao.cracha);
    buscarRelatoriosPorTras();   // pode ser o aviso "Seu relatório chegou"
}

// Notificações já liberadas neste celular: confere se o endereço do Firebase mudou (sem perguntar nada).
// Vendo como um líder (modo administrador), não: o celular do administrador não vira o aparelho do líder.
function conferirNotificacoes() {
    const sessao = logado ? sessaoAtual() : null;
    if (sessao && !sessao.admin) notificacoes.conferir(sessao.cracha);
}

// Modo administrador (29/12): trocou de líder ou voltou ao próprio perfil. O app recomeça pela Início,
// agora com o crachá novo em tudo (as OS, a programação, os avisos, os PDFs).
window.addEventListener('quem-mudou', () => {
    if (!logado) return;
    descartarRascunho();        // a OS pela metade era do outro
    apontamento.descartar();
    esquecerUltimaBusca();      // a Início busca tudo de novo
    mostrarNumeroNaAba('relatorios', numeroGuardado());
    if (location.hash && location.hash !== '#inicio') location.hash = '#inicio';   // o hashchange desenha
    else trocarDeTela('troca');
    buscarRelatoriosPorTras();
    conferirNotificacoes();     // voltou ao próprio perfil: confere o endereço do celular dele
});

function avisarRecusadas(recusadas) {
    const ok = criar('button', 'botao verde', 'Entendi');
    ok.type = 'button';
    const janela = abrirJanela({
        titulo: 'Não deu para enviar',
        conteudo: [
            criar('p', 'janela-texto', recusadas.length > 1
                ? 'Estas OS estavam guardadas no celular e o servidor não aceitou. Elas saíram da fila:'
                : 'Esta OS estava guardada no celular e o servidor não aceitou. Ela saiu da fila:'),
            por(criar('ul', 'lista-recusadas'), ...recusadas.map(texto => criar('li', '', texto))),
            ok
        ]
    });
    ok.addEventListener('click', () => janela.fechar());
}

// O número em cima do ícone da aba PDFs: quantos relatórios o líder ainda não baixou (29/12)
function mostrarNumeroNaAba(id, quantos) {
    const link = menu.querySelector(`.aba[data-aba="${id}"]`);
    if (!link) return;
    const numero = link.querySelector('.numero-aba');
    numero.textContent = quantos > 9 ? '9+' : quantos > 0 ? String(quantos) : '';
    numero.hidden = !(quantos > 0);
    link.setAttribute('aria-label', quantos > 0 ? `PDFs, ${quantos} ${quantos > 1 ? 'relatórios novos' : 'relatório novo'}` : 'PDFs');
}
window.addEventListener('relatorios-novos', evento => mostrarNumeroNaAba('relatorios', Number(evento.detail) || 0));

// Busca a lista dos relatórios por trás (ao entrar e quando chega uma notificação): sem internet, fica o guardado
function buscarRelatoriosPorTras() {
    if (!logado) return;
    mostrarNumeroNaAba('relatorios', numeroGuardado());
    if (navigator.onLine) atualizarRelatorios().catch(() => { /* internet ruim: fica o número guardado */ });
}

function aoEntrar() {
    logado = true;
    if (location.hash && location.hash !== '#inicio') location.hash = '#inicio';   // o hashchange desenha
    else trocarDeTela('troca');
    baixarListasPorTras();
    espelharFila();   // o passe novo vai para o sw.js
    conferirOQueFoiPeloFundo().finally(mandarFila);
    conferirNotificacoes();
    buscarRelatoriosPorTras();
}

function aoSair() {
    logado = false;
    mostrarNumeroNaAba('relatorios', 0);
    espelharFila();   // sem passe: o sw.js para de mandar
    esquecerUltimaBusca();   // entrou de novo logo em seguida: a Início busca tudo outra vez
    trocarDeTela('troca');
}

// O servidor disse que o passe venceu: volta para o login com o aviso
window.addEventListener('passe-invalido', () => {
    if (!logado) return;
    logado = false;
    espelharFila();   // o passe venceu: o sw.js para de mandar
    esquecerUltimaBusca();
    recadoDoLogin = 'Sua sessão venceu. Entre de novo com a sua senha.';
    desenhar();
});

// Atalhos do ícone do app (23/12): segurando o ícone (Android) ou com o botão direito na barra de tarefas
// (Windows), aparecem "Abrir OS" e "Apontar" (manifest.json). O atalho abre o app com ?atalho=abrir-os
// (ou apontar). Depois de entrar, a Início abre a janela certa, igual a tocar no botão dela.
const ACOES_DOS_ATALHOS = { 'abrir-os': () => abrirPerguntaDaProgramacao(), apontar: () => abrirQualOS() };

function lerAtalho() {
    const params = new URLSearchParams(location.search);
    const atalho = params.get('atalho');
    if (!atalho) return null;
    params.delete('atalho');   // tira do endereço: recarregar a página não abre a janela de novo
    const resto = params.toString();
    history.replaceState(history.state, '', location.pathname + (resto ? '?' + resto : '') + location.hash);
    return ACOES_DOS_ATALHOS[atalho] ? atalho : null;
}

function abrirAtalho() {
    const atalho = atalhoPendente;
    atalhoPendente = null;
    setTimeout(() => {
        if (logado && idNaTela === 'inicio' && !document.body.classList.contains('sem-rolagem')) ACOES_DOS_ATALHOS[atalho]();
    }, 350);
}

// Trocar de aba passando o dedo (só entre as abas do menu: Kaique, 23/12)
let proximaSemAnimacao = false;   // a troca pelo dedo já chegou animada: a próxima tela entra sem animar de novo
const deslizar = ligarDeslizar({
    tela,
    abaNaTela: () => (logado && !document.body.classList.contains('tela-cheia') ? numeroDaAba(idNaTela) : -1),
    abaDoLado: (numero, lado) => ABAS[numero + lado] || null,
    mostrarPrevia: (aba, caixa) => aba.mostrar(caixa, { aoSair, parametro: '' }),
    // O bolso da aba escolhida acompanha o dedo (progresso: quanto já foi para a aba do lado)
    aoMover: (progresso, transicao) => {
        marcador.style.transition = transicao;
        menu.style.setProperty('--arrasto', String(progresso));
    },
    // Soltou e vai trocar: o nome da aba nova fica verde na hora (o bolso já está indo junto com a tela)
    aoDecidir: aba => marcarNome(aba.id),
    irPara: (aba, previa) => {
        proximaSemAnimacao = true;
        previaParaAdotar = previa ? { id: aba.id, caixa: previa.caixa, parar: previa.parar } : null;
        vibrar('leve');
        dicaVista();   // já sabe trocar de aba com o dedo: a dica não precisa mais aparecer
        location.hash = '#' + aba.id;
    }
});

// Puxar a tela para baixo para atualizar (Início e Minhas OS; cada tela diz o que fazer)
ligarPuxar({
    tela,
    podeComecar: () => logado && !document.body.classList.contains('tela-cheia') && !document.body.classList.contains('sem-rolagem')
});

window.addEventListener('hashchange', evento => {
    const antes = profundidadeAtual();
    aoTrocarDeTela(evento);
    const depois = profundidadeAtual();
    const id = location.hash.replace('#', '') || 'inicio';
    const direcao = proximaSemAnimacao ? 'nenhuma' : direcaoDaTroca(idNaTela, id, antes, depois);
    proximaSemAnimacao = false;
    trocarDeTela(direcao);
});

// Funciona sem internet: o sw.js guarda os arquivos do app no celular
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(erro => console.warn('Não registrei o sw.js:', erro));
}

// A internet voltou: manda o que estava guardado
window.addEventListener('online', mandarFila);

let atalhoPendente = lerAtalho();   // antes do histórico: o endereço fica limpo
comecarHistorico();
montarMenu();
desenhar();
if (logado) {
    baixarListasPorTras();
    espelharFila();
    conferirOQueFoiPeloFundo().finally(mandarFila);   // primeiro tira o que foi com o app fechado
    conferirNotificacoes();
    buscarRelatoriosPorTras();
}
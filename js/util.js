// =============================================================
// util.js: peças pequenas que todas as telas usam
// =============================================================
// Regra do app: nada de innerHTML. Todo texto entra com textContent (ou append de texto),
// então um nome de fazenda com "<script>" aparece como texto e nunca vira código.

// A versão do app (aparece na janela da conta, para saber qual está aberta).
// 29/12: "Versão dia/mês (entrega do dia)", sem o "parte" da construção (o líder também vê)
export const VERSAO_DO_APP = 'Versão 30/12 (2)';

// Cria um elemento com classe e texto (o mesmo jeito do portal)
export function criar(tag, classe, texto) {
    const elemento = document.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto !== undefined && texto !== null) elemento.textContent = texto;
    return elemento;
}

// Põe os filhos dentro do pai (pula o que vier vazio) e devolve o pai
export function por(pai, ...filhos) {
    for (const filho of filhos.flat()) {
        if (filho === null || filho === undefined || filho === false) continue;
        pai.append(filho);   // texto entra como texto, nunca como HTML
    }
    return pai;
}

// ---------- Animações ----------
// Desligadas quando o celular pede menos movimento (Acessibilidade → Remover animações)
export function animacoesLigadas() {
    return !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

// Toca uma animação do CSS num elemento (a classe dela) e tira a classe quando termina
export function animar(elemento, classe) {
    if (!elemento || !animacoesLigadas()) return;
    for (const c of [...elemento.classList]) if (c.startsWith('anima-')) elemento.classList.remove(c);
    void elemento.offsetWidth;   // recomeça a animação, se a mesma classe acabou de sair
    elemento.classList.add(classe);
    const tirar = () => elemento.classList.remove(classe);
    elemento.addEventListener('animationend', evento => { if (evento.target === elemento) tirar(); }, { once: true });
    setTimeout(tirar, 700);   // se o navegador não avisar o fim
}

// ---------- Vibração (23/12) ----------
// Curtinha, só no Android: o iPhone não deixa o navegador vibrar (lá não acontece nada).
// leve: trocou de aba com o dedo ou puxou para atualizar; sucesso: enviou; erro: algo não passou.
const VIBRACOES = { leve: 10, sucesso: [14, 60, 24], erro: [40, 60, 40] };
export function vibrar(tipo = 'leve') {
    try {
        if (typeof navigator.vibrate === 'function') navigator.vibrate(VIBRACOES[tipo] || VIBRACOES.leve);
    } catch (erro) { /* este aparelho não vibra */ }
}

// ---------- A barra de cima do celular (23/12) ----------
// A cor da barra (theme-color) é a do topo da tela: o fundo nas abas e no login, o branco nas telas cheias.
// Com janela aberta, ela escurece junto com o fundo escuro (uma vez para cada janela aberta).
export const COR_DO_FUNDO = '#F4F5F2';
export const COR_DO_TOPO = '#FFFFFF';
export const COR_DA_FAIXA = '#B42318';   // modo administrador (29/12): a faixa vermelha fica no topo de todas as telas
const COR_DA_SOMBRA = [23, 32, 26];   // o fundo escuro da janela: rgba(23, 32, 26, 0.5)

export function corComSombra(cor) {
    const hex = String(cor).replace('#', '');
    const partes = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
    if (hex.length !== 6 || partes.some(isNaN)) return cor;
    return '#' + partes.map((c, i) => Math.round(c * 0.5 + COR_DA_SOMBRA[i] * 0.5).toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function pintarBarra() {
    let cor = document.body.classList.contains('vendo-como') ? COR_DA_FAIXA
        : document.body.classList.contains('tela-cheia') ? COR_DO_TOPO : COR_DO_FUNDO;
    const janelasAbertas = document.querySelectorAll('.fundo-escuro').length;
    for (let i = 0; i < janelasAbertas; i++) cor = corComSombra(cor);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta && meta.content !== cor) meta.content = cor;
}

// Recado rápido embaixo da tela, que some sozinho
let tempoDoRecado = null;
export function recado(texto, segundos = 3.5) {
    const caixa = document.getElementById('recado');
    if (!caixa) return;
    caixa.textContent = texto;
    caixa.hidden = false;
    clearTimeout(tempoDoRecado);
    tempoDoRecado = setTimeout(() => { caixa.hidden = true; }, segundos * 1000);
}

// ---------- Voltar ----------
// O "voltar" das telas faz o mesmo que o voltar do celular (volta para a tela de onde o líder veio).
// Se não tem tela antes (o app abriu direto nesta), vai para o destino que a tela pediu.
// Para saber isso, cada tela guarda no histórico do navegador quantos passos ela está do começo.
let profundidade = 0;      // quantas telas do app tem antes desta no histórico
let substituindo = false;  // a próxima troca de tela substitui a atual (não é um passo à frente)
let telaAnterior = '';     // de qual tela o líder acabou de vir ("#abrir/onde", por exemplo)

export function telaDeOnde() { return telaAnterior; }

// Quantas telas do app tem antes desta no histórico (o app usa para saber se entrou numa tela ou voltou)
export function profundidadeAtual() { return profundidade; }

export function comecarHistorico() {
    const estado = history.state;
    if (estado && typeof estado.passo === 'number') profundidade = estado.passo;
    else history.replaceState({ passo: 0 }, '');
}

// Chamado a cada troca de tela (hashchange)
export function aoTrocarDeTela(evento) {
    telaAnterior = evento && evento.oldURL ? new URL(evento.oldURL).hash : '';
    const estado = history.state;
    if (estado && typeof estado.passo === 'number' && !substituindo) { profundidade = estado.passo; return; }   // voltou ou avançou no histórico
    if (!substituindo) profundidade += 1;   // tela nova, um passo à frente
    substituindo = false;
    history.replaceState({ passo: profundidade }, '');
}

export function voltar(destino) {
    if (profundidade > 0) { history.back(); return; }
    substituirTela(destino);
}

// A última aba do menu (Início, Minhas OS...) em que o líder esteve: onde ela está no histórico.
// Depois de enviar uma OS, o app volta para ela sem deixar as telas do Abrir OS para trás no voltar.
let profundidadeDaAba = null;
export function lembrarAba() { profundidadeDaAba = profundidade; }

export function voltarParaAba(destino = '#inicio') {
    const passos = profundidadeDaAba === null ? 0 : profundidade - profundidadeDaAba;
    if (passos > 0) history.go(-passos);
    else substituirTela(destino);
}

// Troca a tela sem deixar a atual no histórico (ex.: abriu uma tela que não tem o que mostrar)
export function substituirTela(destino) {
    if (location.hash === destino) return;
    substituindo = true;
    location.replace(destino);
}

// ---------- Fileira que rola para o lado (os filtros de Minhas OS) ----------
// No celular, rola com o dedo (o navegador já faz). No computador, com a rodinha do mouse ou arrastando.
// Enquanto tem mais para um lado, aquela ponta fica esmaecida (classes tem-antes e tem-depois).
// Devolve { atualizar, parar }: atualizar depois de redesenhar o que está dentro; parar quando sair da tela.
export function rolarDeLado(fileira) {
    let arrastando = null;   // { x, inicio, moveu, id }
    let arrastou = false;    // acabou de arrastar: o clique que vem junto não troca de filtro

    function atualizar() {
        const sobra = fileira.scrollWidth - fileira.clientWidth;
        fileira.classList.toggle('tem-antes', sobra > 1 && fileira.scrollLeft > 1);
        fileira.classList.toggle('tem-depois', sobra > 1 && fileira.scrollLeft < sobra - 1);
    }

    // Rodinha do mouse em cima da fileira: rola para o lado (e a página fica parada)
    function rodinha(evento) {
        if (fileira.scrollWidth <= fileira.clientWidth + 1) return;
        if (Math.abs(evento.deltaX) >= Math.abs(evento.deltaY)) return;   // o touchpad já rola para o lado sozinho
        const antes = fileira.scrollLeft;
        fileira.scrollLeft += evento.deltaY * (evento.deltaMode === 1 ? 16 : 1);
        if (fileira.scrollLeft !== antes) evento.preventDefault();
    }

    // Arrastar com o mouse (o dedo o navegador já cuida)
    function apertou(evento) {
        if (evento.pointerType !== 'mouse' || evento.button !== 0) return;
        arrastando = { x: evento.clientX, inicio: fileira.scrollLeft, moveu: false, id: evento.pointerId };
    }

    function moveu(evento) {
        if (!arrastando || evento.pointerId !== arrastando.id) return;
        const dx = evento.clientX - arrastando.x;
        if (!arrastando.moveu) {
            if (Math.abs(dx) < 6) return;   // tremidinha do clique: ainda é clique
            arrastando.moveu = true;
            fileira.classList.add('arrastando');
            try { fileira.setPointerCapture(evento.pointerId); } catch (erro) { /* sem a captura, arrasta igual */ }
        }
        fileira.scrollLeft = arrastando.inicio - dx;
    }

    function soltou() {
        if (!arrastando) return;
        if (arrastando.moveu) {
            arrastou = true;
            setTimeout(() => { arrastou = false; }, 0);
        }
        arrastando = null;
        fileira.classList.remove('arrastando');
    }

    function clique(evento) {
        if (!arrastou) return;
        evento.preventDefault();
        evento.stopPropagation();
    }

    fileira.classList.add('rola-de-lado');
    fileira.addEventListener('scroll', atualizar, { passive: true });
    fileira.addEventListener('wheel', rodinha, { passive: false });
    fileira.addEventListener('pointerdown', apertou);
    fileira.addEventListener('pointermove', moveu);
    fileira.addEventListener('pointerup', soltou);
    fileira.addEventListener('pointercancel', soltou);
    fileira.addEventListener('lostpointercapture', soltou);
    fileira.addEventListener('click', clique, true);
    const observador = typeof ResizeObserver === 'function' ? new ResizeObserver(atualizar) : null;
    if (observador) observador.observe(fileira);
    return { atualizar, parar: () => { if (observador) observador.disconnect(); } };
}

// ---------- Números e datas ----------

// 7.69 → "7,69"
// 29/12 (fluidez): um formatador só, criado uma vez (criar um a cada número pesava nas listas compridas)
const DUAS_CASAS = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function ha(numero) {
    return DUAS_CASAS.format(Number(numero) || 0);
}

// "05/11/2026 07:10" → momento em milissegundos (0 se não der para ler)
export function lerData(texto) {
    const m = String(texto || '').match(/(\d{2})\/(\d{2})\/(\d{4})(?:\D+(\d{2}):(\d{2}))?/);
    return m ? new Date(m[3], m[2] - 1, m[1], m[4] || 0, m[5] || 0).getTime() : 0;
}

// Data em "qui 24/11" (o dia da semana ajuda o líder a se achar na semana)
export function diaCurto(data) {
    const d = data instanceof Date ? data : new Date(data);
    if (isNaN(d)) return '';
    const semana = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][d.getDay()];
    return `${semana} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// Data e hora em "24/11 às 07:10"
export function diaEHora(data) {
    const d = data instanceof Date ? data : new Date(data);
    if (isNaN(d)) return '';
    const dois = n => String(n).padStart(2, '0');
    return `${dois(d.getDate())}/${dois(d.getMonth() + 1)} às ${dois(d.getHours())}:${dois(d.getMinutes())}`;
}

// Quando foi, curto: "hoje", "ontem" ou "seg 21/12". Com a hora: "hoje 09:12", "ontem 17:40" ou "seg 21/12".
// momento: o texto que vem do servidor ("23/12/2026 09:12") ou milissegundos
export function quandoFoi(momento, comHora = false) {
    const ms = typeof momento === 'number' ? momento : lerData(momento);
    if (!ms) return '';
    const d = new Date(ms);
    const dia = new Date(ms);
    dia.setHours(0, 0, 0, 0);
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const dias = Math.round((hoje - dia) / 86400000);
    const hora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (dias === 0) return comHora ? `hoje ${hora}` : 'hoje';
    if (dias === 1) return comHora ? `ontem ${hora}` : 'ontem';
    return diaCurto(d);
}

// "Bom dia", "Boa tarde" ou "Boa noite", pela hora do celular
export function saudacao(agora = new Date()) {
    const hora = agora.getHours();
    if (hora < 12) return 'Bom dia';
    if (hora < 18) return 'Boa tarde';
    return 'Boa noite';
}

// ---------- Textos ----------

// Para comparar sem ligar para acento e maiúscula
export function semAcentos(texto) {
    return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

// O código que vem antes do traço: "250301-TRATOS CANA PLANTA" → "250301"; "1046-1 APLIC..." → "1046"
export function codigoDe(texto) {
    return String(texto || '').split('-')[0].trim();
}

// O nome sem o crachá na frente: "49767 - JOAO DA SILVA" → "JOAO DA SILVA"
export function nomeSemCracha(nome, cracha) {
    const texto = String(nome || cracha || '');
    return texto.replace(new RegExp('^' + String(cracha || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*-\\s*', 'i'), '').trim() || String(cracha || '');
}

// "TRATOS CANA PLANTA" → "Tratos cana planta"
export function frase(texto) {
    const t = String(texto || '').trim().toLowerCase();
    return t.charAt(0).toUpperCase() + t.slice(1);
}

// "250301-TRATOS CANA PLANTA" → "250301 · Tratos cana planta" (como aparece nas telas)
export function codigoENome(texto) {
    const t = String(texto || '').trim();
    const i = t.indexOf('-');
    if (i < 0) return t;
    return `${t.slice(0, i).trim()} · ${frase(t.slice(i + 1))}`;
}

// ['4', '5', '6'] → "4, 5 e 6"
export function emLista(itens) {
    return itens.length > 1 ? `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}` : (itens[0] || '');
}

// Só o primeiro nome, para o "Bom dia, João"
export function primeiroNome(nome) {
    const primeiro = String(nome || '').trim().split(/\s+/)[0] || '';
    return primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase();
}
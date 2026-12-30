// =============================================================
// instalar.js: instalar o app na tela de início (29/12, o "Criar atalho na tela inicial" do app de hoje)
// =============================================================
// No Android (Chrome, Edge, Samsung Internet) e no computador, o navegador avisa quando o app pode ser
// instalado (beforeinstallprompt). O app guarda esse aviso e, quando o líder toca em "Instalar o app",
// o próprio navegador pergunta. No iPhone não existe esse aviso: lá o app mostra o passo a passo do Safari.
// Este arquivo é carregado junto com o app (o aviso chega uma vez só, logo depois de abrir).
//
// O cartão "Instale o app" na Início (29/12, Kaique escolheu "toda vez, até instalar"): no celular, quando o
// app foi aberto pelo navegador. Android: aparece quando o navegador avisa que dá para instalar (já instalado,
// ele não avisa, e o cartão não aparece). iPhone: o Safari não diz se já está instalado, então aparece sempre
// que abrir pelo Safari, com "Como instalar". "Agora não" esconde até fechar o app (sessionStorage).

let pedido = null;   // o aviso do navegador, guardado para quando o líder tocar em "Instalar o app"
const CHAVE_AGORA_NAO = 'instalar_agora_nao';

function avisarQueMudou() {
    window.dispatchEvent(new CustomEvent('aviso-de-instalar'));   // a Início põe ou tira o cartão
}

window.addEventListener('beforeinstallprompt', evento => {
    evento.preventDefault();   // não mostra a barrinha do navegador sozinho (igual ao app de hoje)
    pedido = evento;
    avisarQueMudou();
});
window.addEventListener('appinstalled', () => { pedido = null; avisarQueMudou(); });

// O app já está aberto pelo ícone da tela de início (instalado)?
export function jaInstalado() {
    try {
        if (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches) return true;
    } catch (erro) { /* navegador antigo */ }
    return window.navigator.standalone === true;   // iPhone
}

// iPhone ou iPad (o iPad novo diz que é Mac, mas tem tela de toque)
export function ehIPhone() {
    const ua = navigator.userAgent || '';
    return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

// Celular: tela de toque, sem mouse (o mesmo jeito da dica do dedo)
export function ehCelular() {
    try { return window.matchMedia('(hover: none) and (pointer: coarse)').matches; } catch (erro) { return false; }
}

// O navegador deixou pedir a instalação?
export function podePedir() {
    return !!pedido;
}

// Pede a instalação ao navegador: 'aceitou', 'recusou' ou null (o navegador não deixou pedir).
// Recusou: o cartão da Início some até fechar o app, como no "Agora não".
export async function pedirInstalacao() {
    if (!pedido) return null;
    const esse = pedido;
    pedido = null;   // o aviso só pode ser usado uma vez
    esse.prompt();
    let resposta = 'recusou';
    try {
        const { outcome } = await esse.userChoice;
        if (outcome === 'accepted') resposta = 'aceitou';
    } catch (erro) { /* fica como recusou */ }
    if (resposta === 'recusou') adiarAvisoDeInstalar();
    else avisarQueMudou();
    return resposta;
}

// ---------- O cartão da Início ----------

function adiado() {
    try { return sessionStorage.getItem(CHAVE_AGORA_NAO) === '1'; } catch (erro) { return false; }
}

// 'instalar' (o navegador pergunta), 'como-instalar' (iPhone: o passo a passo) ou null (não mostra)
export function avisoDeInstalar() {
    if (jaInstalado() || !ehCelular() || adiado()) return null;
    if (pedido) return 'instalar';
    return ehIPhone() ? 'como-instalar' : null;
}

// "Agora não": some até fechar o app; na próxima vez que abrir, volta
export function adiarAvisoDeInstalar() {
    try { sessionStorage.setItem(CHAVE_AGORA_NAO, '1'); } catch (erro) { /* sem como guardar: some só desta vez */ }
    avisarQueMudou();
}
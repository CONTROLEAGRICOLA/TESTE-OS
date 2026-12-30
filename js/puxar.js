// =============================================================
// puxar.js: puxar a tela para baixo para atualizar (23/12)
// =============================================================
// Na Início e em Minhas OS: com a tela no topo, puxar para baixo faz a tela descer junto com o dedo
// (com resistência) e a rodinha aparecer no espaço que abre em cima (24/12, pedido do Kaique).
// Passou do ponto (a rodinha fica verde e o celular vibra de leve) e soltou: a tela fica um pouco
// para baixo, com a rodinha girando, enquanto atualiza tudo (igual ao botão de atualizar do topo
// da Início); terminou, a tela sobe de volta. Não chegou no ponto: a tela volta e nada acontece.
// Cada tela diz o que fazer com quandoPuxar(caixa, funcao). A prévia da aba do lado (deslizar) não conta.
// O mouse não faz nada: é só o dedo (no computador continua o botão do topo).
import { criar, vibrar, animacoesLigadas } from './util.js';
import { icone } from './icones.js';

const PONTO = 72;      // quanto a tela desce (já com a resistência do dedo) para valer
const MAXIMO = 120;    // a tela não desce mais que isto
const DESCANSO = 60;   // onde a tela espera enquanto atualiza
const RODA = 42;       // o tamanho da rodinha (a mesma medida do CSS)
const VOLTA = 'transform 0.28s cubic-bezier(0.2, 0.8, 0.2, 1)';   // a tela indo para o lugar
let atual = null;      // o que a tela aberta faz ao puxar (null: esta tela não atualiza puxando)

// A prévia da aba do lado também diz o que fazer, mas só vale se ela virar a tela (30/12: a prévia é adotada no fim do deslizar)
const daPrevia = new WeakMap();

// A tela que está aberta diz o que fazer ao puxar (a função pode devolver uma promessa: a rodinha gira até ela acabar)
export function quandoPuxar(caixa, funcao) {
    if (!caixa) return;
    if (caixa.id === 'tela') atual = funcao;
    else daPrevia.set(caixa, funcao);
}

// A prévia virou a tela: o puxar dela passa a valer
export function adotarPuxar(caixa) {
    atual = (caixa && daPrevia.get(caixa)) || null;
}

// Trocou de tela: a nova diz de novo (se não disser, puxar não faz nada nela)
export function esquecerPuxar() {
    atual = null;
}

// tela: o lugar das telas (#tela). podeComecar(): false em tela cheia, login ou com janela aberta.
export function ligarPuxar({ tela, podeComecar }) {
    const roda = criar('div', 'puxar');
    roda.setAttribute('aria-hidden', 'true');
    roda.append(icone('atualizar'));
    document.body.append(roda);
    let gesto = null;
    let atualizando = false;
    let pagina = null;   // a página que desce junto com o dedo

    tela.addEventListener('touchstart', evento => {
        gesto = null;
        if (atualizando || !atual || evento.touches.length !== 1) return;
        if (window.scrollY > 0 || !podeComecar()) return;   // só com a tela no topo
        const toque = evento.touches[0];
        gesto = { fase: 'decidindo', x: toque.clientX, y: toque.clientY, passou: false };
    }, { passive: true });

    tela.addEventListener('touchmove', evento => {
        if (!gesto || gesto.fase === 'nao') return;
        if (evento.touches.length !== 1) { soltar(true); return; }   // dois dedos: é zoom
        const toque = evento.touches[0];
        const dx = toque.clientX - gesto.x;
        const dy = toque.clientY - gesto.y;
        if (gesto.fase === 'decidindo') {
            if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { gesto.fase = 'nao'; return; }   // para o lado: é o trocar de aba
            if (dy < -6 || window.scrollY > 0) { gesto.fase = 'nao'; return; }                     // para cima: é rolagem
            if (dy < 10) return;                                                                    // ainda não deu para saber
            gesto.fase = 'puxando';
            gesto.y = toque.clientY;   // conta daqui (sem o pulinho do começo)
            pagina = tela.firstElementChild;
            if (pagina) pagina.style.transition = 'none';   // a tela vai junto com o dedo, sem atraso
            roda.className = 'puxar puxando';
        }
        // A página já está no topo e não estica (overscroll-behavior: none no CSS): não precisa impedir nada.
        // Se o dedo voltou para cima e a página começou a rolar, desiste do puxar (sem atualizar).
        if (window.scrollY > 0) { soltar(true); return; }
        const descida = Math.min(MAXIMO, Math.max(0, (toque.clientY - gesto.y) * 0.55));
        mostrar(descida);
        if (!gesto.passou && descida >= PONTO) {
            gesto.passou = true;
            roda.classList.add('pronta');
            vibrar('leve');
        } else if (gesto.passou && descida < PONTO) {
            gesto.passou = false;   // voltou o dedo antes de soltar: não vale
            roda.classList.remove('pronta');
        }
    }, { passive: true });   // 29/12 (fluidez): passivo, a rolagem não espera o app

    tela.addEventListener('touchend', () => soltar(false));
    tela.addEventListener('touchcancel', () => soltar(true));

    // A tela desce e a rodinha fica no meio do espaço que abriu em cima (o desenho gira conforme puxa)
    function mostrar(descida) {
        if (pagina) pagina.style.transform = descida ? `translate3d(0, ${Math.round(descida)}px, 0)` : '';
        roda.style.transform = `translate3d(-50%, ${Math.round(descida / 2 - RODA / 2)}px, 0)`;
        roda.style.opacity = String(Math.min(1, descida / 40));
        roda.style.setProperty('--giro', `${Math.round(descida * 3.2)}deg`);
    }

    async function soltar(cancelado) {
        const g = gesto;
        gesto = null;
        if (!g || g.fase !== 'puxando') return;
        const funcao = atual;
        if (cancelado || !g.passou || !funcao) { recolher(); return; }
        // Vale: a tela fica um pouco para baixo e a rodinha gira no espaço até terminar de atualizar
        atualizando = true;
        const suave = animacoesLigadas();
        if (pagina) {
            pagina.style.transition = suave ? VOLTA : 'none';
            pagina.style.transform = `translate3d(0, ${DESCANSO}px, 0)`;
        }
        roda.className = 'puxar atualizando';
        roda.style.transform = `translate3d(-50%, ${DESCANSO / 2 - RODA / 2}px, 0)`;
        roda.style.opacity = '';
        try {
            await funcao();
        } catch (erro) {
            console.error(erro);
        }
        atualizando = false;
        recolher();
    }

    // A tela sobe de volta e a rodinha some
    function recolher() {
        const p = pagina;
        pagina = null;
        if (p) {
            p.style.transition = animacoesLigadas() ? VOLTA : 'none';
            p.style.transform = '';
            setTimeout(() => { if (!p.style.transform) p.style.transition = ''; }, 320);
        }
        roda.className = 'puxar recolhendo';
        roda.style.transform = '';
        roda.style.opacity = '';
        roda.style.removeProperty('--giro');
        setTimeout(() => { if (roda.classList.contains('recolhendo')) roda.className = 'puxar'; }, 300);
    }
}
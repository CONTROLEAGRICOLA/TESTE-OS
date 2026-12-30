// =============================================================
// deslizar.js: trocar de aba passando o dedo para o lado (como no Instagram)
// =============================================================
// Só entre as abas do menu (Início, Minhas OS, Relatórios, Calda pronta): decidido com o Kaique (23/12).
// A tela acompanha o dedo e a aba do lado já aparece de verdade, chegando junto.
// Soltou depois de um terço da tela (ou com o dedo rápido): troca. Se não: volta para o lugar.
// Na primeira e na última aba, a tela "puxa com resistência" e volta.
// Não começa em cima de campo de digitar nem de fileira que rola para o lado (os filtros de Minhas OS).
// O mouse não faz nada: é só o dedo.
import { animacoesLigadas } from './util.js';

// tela: o lugar das telas (#tela).
// abaNaTela(): o número da aba que está na tela (0 = Início), ou -1 (login ou tela cheia).
// abaDoLado(numero, lado): a aba do lado (lado 1 = a da direita, -1 = a da esquerda), ou null.
// mostrarPrevia(aba, caixa): desenha a aba dentro da caixa e devolve a função que desliga ela.
// aoMover(progresso, transicao): para o menu acompanhar o dedo. progresso vai de -1 a 1 (1 = chegou na aba da direita);
//   transicao é a do CSS ('none' enquanto o dedo arrasta; ao soltar, a mesma da tela; '' quando acabou sem trocar).
// irPara(aba): troca de aba de verdade (sem animação: a tela já chegou no lugar).
// Devolve { cancelar }: o app chama quando troca de tela por outro motivo no meio do gesto.
export function ligarDeslizar({ tela, abaNaTela, abaDoLado, mostrarPrevia, aoMover = () => {}, irPara }) {
    let gesto = null;           // o dedo que está na tela
    let ignorarClique = false;  // acabou de arrastar: o toque que vem junto não abre nada

    tela.addEventListener('touchstart', comecou, { passive: true });
    tela.addEventListener('touchmove', moveu, { passive: false });
    tela.addEventListener('touchend', () => soltou(false));
    tela.addEventListener('touchcancel', () => soltou(true));
    tela.addEventListener('click', evento => {
        if (!ignorarClique) return;
        evento.preventDefault();
        evento.stopPropagation();
    }, true);

    function comecou(evento) {
        if (gesto && gesto.fase === 'animando') return;
        if (gesto) limpar();
        if (evento.touches.length !== 1) return;   // dois dedos: é zoom
        const numero = abaNaTela();
        if (numero < 0 || document.body.classList.contains('sem-rolagem')) return;   // tela cheia, login ou janela aberta
        if (!podeComecarEm(evento.target)) return;
        const toque = evento.touches[0];
        gesto = { fase: 'decidindo', x: toque.clientX, y: toque.clientY, numero, dx: 0, ultimoX: toque.clientX, ultimoT: evento.timeStamp, velocidade: 0 };
    }

    // Não começa em campo de digitar nem em quem rola para o lado sozinho (a fileira dos filtros)
    function podeComecarEm(alvo) {
        for (let el = alvo; el && el !== tela && el.nodeType === 1; el = el.parentElement) {
            if (el.matches('input, textarea, select, [contenteditable="true"], [data-sem-deslizar]')) return false;
            if (el.scrollWidth > el.clientWidth + 1) {
                const rola = getComputedStyle(el).overflowX;
                if (rola === 'auto' || rola === 'scroll') return false;
            }
        }
        return true;
    }

    function moveu(evento) {
        if (!gesto || gesto.fase === 'animando' || gesto.fase === 'nao') return;
        if (evento.touches.length !== 1) { soltou(true); return; }   // pôs o segundo dedo: desiste
        const toque = evento.touches[0];
        const dx = toque.clientX - gesto.x;
        const dy = toque.clientY - gesto.y;
        if (gesto.fase === 'decidindo') {
            if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { gesto.fase = 'nao'; return; }   // está rolando para baixo ou para cima
            if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.4) return;   // ainda não deu para saber
            comecarArrastar(dx);
        }
        if (evento.cancelable) evento.preventDefault();   // arrastando para o lado: a página não rola junto
        const dt = evento.timeStamp - gesto.ultimoT;
        if (dt > 0) gesto.velocidade = 0.7 * ((toque.clientX - gesto.ultimoX) / dt) + 0.3 * gesto.velocidade;
        gesto.ultimoX = toque.clientX;
        gesto.ultimoT = evento.timeStamp;
        posicionar(dx);
    }

    // Começou a arrastar: a aba do lado aparece (de verdade) do lado de fora da tela
    function comecarArrastar(dx) {
        gesto.fase = 'arrastando';
        gesto.largura = tela.clientWidth || window.innerWidth;
        gesto.pagina = tela.firstElementChild;
        gesto.lado = dx < 0 ? 1 : -1;   // arrastou para a esquerda: vem a aba da direita
        gesto.aba = abaDoLado(gesto.numero, gesto.lado);
        tela.classList.add('deslizando');
        if (!gesto.aba) return;
        const caixa = document.createElement('div');
        caixa.className = 'previa-aba';
        caixa.setAttribute('aria-hidden', 'true');
        caixa.style.top = `${window.scrollY}px`;
        caixa.style.height = `${window.innerHeight}px`;
        caixa.style.transform = `translate3d(${gesto.lado * gesto.largura}px, 0, 0)`;
        tela.append(caixa);
        gesto.caixa = caixa;
        try {
            const parar = mostrarPrevia(gesto.aba, caixa);
            gesto.parar = typeof parar === 'function' ? parar : null;
        } catch (erro) {
            console.error(erro);
            gesto.parar = null;
        }
    }

    // A tela anda com o dedo. Para o lado que não tem aba (ou voltando além do começo): puxa com resistência.
    function posicionar(dx) {
        const praOndeTemAba = gesto.aba && Math.sign(dx) === -gesto.lado;
        const x = praOndeTemAba ? dx : dx / 3;
        gesto.dx = x;
        if (gesto.pagina) gesto.pagina.style.transform = `translate3d(${x}px, 0, 0)`;
        if (gesto.caixa) gesto.caixa.style.transform = `translate3d(${x + gesto.lado * gesto.largura}px, 0, 0)`;
        mover(progressoDe(x), 'none');
    }

    // Quanto a tela já andou até a aba do lado (0 a 1, com o sinal do lado). Sem aba daquele lado: 0.
    function progressoDe(x) {
        if (!gesto || !gesto.aba) return 0;
        const p = -x / gesto.largura;
        if (Math.sign(p) !== gesto.lado) return 0;
        return Math.max(-1, Math.min(1, p));
    }

    function mover(progresso, transicao) {
        try { aoMover(progresso, transicao); } catch (erro) { console.error(erro); }
    }

    function soltou(cancelado) {
        if (!gesto) return;
        if (gesto.fase !== 'arrastando') { gesto = null; return; }
        gesto.fase = 'animando';
        ignorarClique = true;
        setTimeout(() => { ignorarClique = false; }, 400);
        const largura = gesto.largura;
        const praOndeTemAba = gesto.aba && Math.sign(gesto.dx) === -gesto.lado;
        const rapido = Math.abs(gesto.velocidade) > 0.45 && Math.sign(gesto.velocidade) === -gesto.lado && Math.abs(gesto.dx) > 30;
        const troca = !cancelado && praOndeTemAba && (Math.abs(gesto.dx) > largura / 3 || rapido);
        const destino = troca ? -gesto.lado * largura : 0;
        const esteGesto = gesto;
        animarAte(destino, () => {
            if (gesto !== esteGesto) return;   // trocou de tela por outro caminho no meio: já foi limpo
            if (!troca) { limpar(); return; }
            const { aba, parar } = gesto;
            gesto = null;
            if (parar) parar();   // a prévia sai do ar; a aba de verdade é desenhada no lugar dela
            irPara(aba);
        });
    }

    function animarAte(x, depois) {
        const g = gesto;
        const distancia = Math.abs(x - g.dx);
        const duracao = animacoesLigadas() ? Math.round(Math.min(260, Math.max(120, distancia / g.largura * 320))) : 0;
        const transicao = duracao ? `transform ${duracao}ms cubic-bezier(0.2, 0.8, 0.2, 1)` : 'none';
        if (g.pagina) {
            g.pagina.style.transition = transicao;
            g.pagina.style.transform = `translate3d(${x}px, 0, 0)`;
        }
        if (g.caixa) {
            g.caixa.style.transition = transicao;
            g.caixa.style.transform = `translate3d(${x + g.lado * g.largura}px, 0, 0)`;
        }
        mover(progressoDe(x), transicao);
        setTimeout(depois, duracao + 16);
    }

    // Volta tudo como estava (desiste do gesto)
    function limpar() {
        const g = gesto;
        gesto = null;
        if (!g) return;
        if (g.parar) { try { g.parar(); } catch (erro) { console.error(erro); } }
        if (g.caixa) g.caixa.remove();
        if (g.pagina) { g.pagina.style.transition = ''; g.pagina.style.transform = ''; }
        tela.classList.remove('deslizando');
        if (g.fase === 'arrastando' || g.fase === 'animando') mover(0, '');
    }

    return { cancelar: limpar };
}
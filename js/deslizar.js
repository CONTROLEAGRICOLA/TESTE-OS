// =============================================================
// deslizar.js: trocar de aba passando o dedo para o lado (como no Instagram)
// =============================================================
// Só entre as abas do menu (Início, Minhas OS, Relatórios, Calda pronta): decidido com o Kaique (23/12).
// A tela acompanha o dedo e a aba do lado já aparece de verdade, chegando junto.
// Soltou depois de um terço da tela (ou com o dedo rápido): troca. Se não: volta para o lugar.
// Na primeira e na última aba, a tela "puxa com resistência" e volta.
// Não começa em cima de campo de digitar nem de fileira que rola para o lado (os filtros de Minhas OS).
// O mouse não faz nada: é só o dedo.
//
// 30/12 (vídeo do iPhone do Kaique, "a transição não tá fluida"):
// - Ao soltar, a tela dava um salto de uns 150 px num quadro só e depois se arrastava devagar até o fim.
//   Agora ela sai na mesma velocidade do dedo e vai freando até o lugar (a curva é calculada a cada soltar).
// - A aba nova fica verde na hora em que o dedo solta (antes ficava uns 150 ms depois de a tela parar).
// - A prévia vira a tela de verdade no fim: a aba não é desenhada de novo (sem engasgo e sem trabalho dobrado).
// - O cartão em que o dedo encostou deixa de ficar "apertado" quando o deslizar começa.
import { animacoesLigadas } from './util.js';
import { soltarApertado } from './toque.js';

// tela: o lugar das telas (#tela).
// abaNaTela(): o número da aba que está na tela (0 = Início), ou -1 (login ou tela cheia).
// abaDoLado(numero, lado): a aba do lado (lado 1 = a da direita, -1 = a da esquerda), ou null.
// mostrarPrevia(aba, caixa): desenha a aba dentro da caixa e devolve a função que desliga ela.
// aoMover(progresso, transicao): para o menu acompanhar o dedo. progresso vai de -1 a 1 (1 = chegou na aba da direita);
//   transicao é a do CSS ('none' enquanto o dedo arrasta; ao soltar, a mesma da tela; '' quando acabou sem trocar).
// aoDecidir(aba): o dedo soltou e vai trocar (a aba nova já pode ficar marcada no menu).
// irPara(aba, previa): troca de aba de verdade (sem animação: a tela já chegou no lugar).
//   previa = { caixa, parar }: a aba já desenhada, para o app usar como a tela (adotar) em vez de desenhar de novo.
// Devolve { cancelar, adotar }: cancelar, quando o app troca de tela por outro motivo no meio do gesto;
//   adotar(caixa), para a prévia virar a página da tela (tira a página velha).
export function ligarDeslizar({ tela, abaNaTela, abaDoLado, mostrarPrevia, aoMover = () => {}, aoDecidir = () => {}, irPara }) {
    let gesto = null;           // o dedo que está na tela
    let ignorarClique = false;  // acabou de arrastar: o toque que vem junto não abre nada
    let esperandoAdotar = null; // a prévia que chegou e o app ainda vai adotar (um instante): outro gesto espera

    // 29/12 (fluidez): o ouvinte do dedo é "passivo": a rolagem para baixo e para cima começa na hora, sem esperar o app.
    // Não precisa impedir nada: nas abas o CSS já diz ao navegador que o lado é do app (touch-action: pan-y).
    tela.addEventListener('touchstart', comecou, { passive: true });
    tela.addEventListener('touchmove', moveu, { passive: true });
    tela.addEventListener('touchend', evento => soltou(false, evento.timeStamp));
    tela.addEventListener('touchcancel', evento => soltou(true, evento.timeStamp));
    tela.addEventListener('click', evento => {
        if (!ignorarClique) return;
        evento.preventDefault();
        evento.stopPropagation();
    }, true);

    function comecou(evento) {
        if (gesto && gesto.fase === 'animando') return;
        if (esperandoAdotar && esperandoAdotar.parentNode === tela && esperandoAdotar.classList.contains('previa-aba')) return;
        esperandoAdotar = null;
        if (gesto) limpar();
        if (evento.touches.length !== 1) return;   // dois dedos: é zoom
        const numero = abaNaTela();
        if (numero < 0 || document.body.classList.contains('sem-rolagem')) return;   // tela cheia, login ou janela aberta
        if (!podeComecarEm(evento.target)) return;
        const toque = evento.touches[0];
        gesto = {
            fase: 'decidindo', x: toque.clientX, y: toque.clientY, numero, dx: 0,
            amostras: [{ t: evento.timeStamp, x: toque.clientX }]   // por onde o dedo passou (para a velocidade ao soltar)
        };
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
        if (evento.touches.length !== 1) { soltou(true, evento.timeStamp); return; }   // pôs o segundo dedo: desiste
        const toque = evento.touches[0];
        const dx = toque.clientX - gesto.x;
        const dy = toque.clientY - gesto.y;
        guardarAmostra(evento.timeStamp, toque.clientX);
        if (gesto.fase === 'decidindo') {
            if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { gesto.fase = 'nao'; return; }   // está rolando para baixo ou para cima
            if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.4) return;   // ainda não deu para saber
            comecarArrastar(dx);
        }
        posicionar(dx);
    }

    // Guarda só os últimos 100 ms do dedo: a velocidade ao soltar é a do fim do gesto
    function guardarAmostra(t, x) {
        const amostras = gesto.amostras;
        amostras.push({ t, x });
        while (amostras.length > 2 && t - amostras[0].t > 100) amostras.shift();
    }

    // A velocidade do dedo ao soltar (px por ms; positivo = para a direita).
    // Se o dedo parou antes de sair da tela, a velocidade é zero (a tela sai parada e acelera sozinha).
    function velocidadeDoDedo(quando) {
        const amostras = gesto.amostras;
        if (!amostras || amostras.length < 2) return 0;
        const ultima = amostras[amostras.length - 1];
        if (typeof quando === 'number' && quando - ultima.t > 80) return 0;
        const primeira = amostras.find(a => ultima.t - a.t <= 80) || amostras[0];
        const dt = ultima.t - primeira.t;
        if (dt < 8) return 0;
        return (ultima.x - primeira.x) / dt;
    }

    // Começou a arrastar: a aba do lado aparece (de verdade) do lado de fora da tela
    function comecarArrastar(dx) {
        gesto.fase = 'arrastando';
        soltarApertado();   // virou deslizar: o cartão em que o dedo encostou não fica mais "apertado"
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

    function soltou(cancelado, quando) {
        if (!gesto) return;
        if (gesto.fase !== 'arrastando') { gesto = null; return; }
        gesto.fase = 'animando';
        ignorarClique = true;   // o toque que vem junto com o soltar (e os toques enquanto a tela anda) não abrem nada
        const largura = gesto.largura;
        const praOndeTemAba = gesto.aba && Math.sign(gesto.dx) === -gesto.lado;
        const dedo = velocidadeDoDedo(quando);
        const rapido = Math.abs(dedo) > 0.45 && Math.sign(dedo) === -gesto.lado && Math.abs(gesto.dx) > 30;
        const troca = !cancelado && praOndeTemAba && (Math.abs(gesto.dx) > largura / 3 || rapido);
        const destino = troca ? -gesto.lado * largura : 0;
        // A tela anda junto com o dedo (ou 1/3 dele, quando puxa com resistência): sai na mesma velocidade
        const velocidade = cancelado ? 0 : (praOndeTemAba ? dedo : dedo / 3);
        const esteGesto = gesto;
        if (troca) {
            try { aoDecidir(gesto.aba); } catch (erro) { console.error(erro); }
        }
        animarAte(destino, velocidade, () => {
            setTimeout(() => { ignorarClique = false; }, 60);   // a tela parou: o próximo toque já vale
            if (gesto !== esteGesto) return;   // trocou de tela por outro caminho no meio: já foi limpo
            if (!troca) { limpar(); return; }
            const { aba, parar, caixa } = gesto;
            gesto = null;
            esperandoAdotar = caixa || null;
            irPara(aba, caixa ? { caixa, parar } : null);   // a prévia vira a tela (o app adota, não desenha de novo)
        });
    }

    // Leva a tela até x, saindo na velocidade do dedo (px por ms) e freando até parar no lugar (30/12).
    // A curva é uma cubic-bezier feita na hora: a inclinação do começo é a velocidade do dedo
    // (0 = sai parada e acelera; 1 = sai na velocidade média; 3 = sai rápida e freia).
    function animarAte(x, velocidade, depois) {
        const g = gesto;
        const distancia = x - g.dx;
        const falta = Math.abs(distancia);
        let duracao = 0;
        let curva = 'linear';
        if (animacoesLigadas() && falta >= 1) {
            const v = Math.max(0, velocidade * Math.sign(distancia));   // só a parte da velocidade que vai para o destino
            const maximo = 170 + 110 * Math.min(1, falta / g.largura);
            duracao = Math.round(Math.min(maximo, Math.max(140, v > 0 ? 1.6 * falta / v : maximo)));
            const inclinacao = Math.min(3, v * duracao / falta);
            curva = `cubic-bezier(0.333, ${(inclinacao / 3).toFixed(3)}, 0.3, 1)`;
        }
        const transicao = duracao ? `transform ${duracao}ms ${curva}` : 'none';
        if (g.pagina) {
            g.pagina.style.transition = transicao;
            g.pagina.style.transform = `translate3d(${x}px, 0, 0)`;
        }
        if (g.caixa) {
            g.caixa.style.transition = transicao;
            g.caixa.style.transform = `translate3d(${x + g.lado * g.largura}px, 0, 0)`;
        }
        g.dx = x;
        mover(progressoDe(x), transicao);
        quandoAcabar(g.caixa || g.pagina, duracao, depois);
    }

    // Chama depois() quando a tela termina de andar (o fim da transição; se o navegador não avisar, pelo relógio)
    function quandoAcabar(el, duracao, depois) {
        if (!duracao || !el) { requestAnimationFrame(() => depois()); return; }
        let feito = false;
        const acabou = () => {
            if (feito) return;
            feito = true;
            el.removeEventListener('transitionend', aoTerminar);
            clearTimeout(relogio);
            depois();
        };
        const aoTerminar = evento => { if (evento.target === el && evento.propertyName === 'transform') acabou(); };
        el.addEventListener('transitionend', aoTerminar);
        const relogio = setTimeout(acabou, duracao + 120);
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

    // A prévia vira a página da tela: sai a página velha e a página da prévia passa para a tela (sem a caixa).
    // Mudar de lugar faria as fileiras que rolam para o lado (os filtros) voltarem para o começo: guarda onde estavam.
    function adotar(caixa) {
        esperandoAdotar = null;
        const rolados = [];
        for (const el of caixa.querySelectorAll('*')) {
            if (el.scrollLeft || el.scrollTop) rolados.push([el, el.scrollLeft, el.scrollTop]);
        }
        for (const filho of [...tela.children]) {
            if (filho !== caixa) filho.remove();
        }
        caixa.replaceWith(...caixa.childNodes);
        for (const [el, x, y] of rolados) {
            el.scrollLeft = x;
            el.scrollTop = y;
        }
        tela.classList.remove('deslizando');
    }

    return { cancelar: limpar, adotar };
}
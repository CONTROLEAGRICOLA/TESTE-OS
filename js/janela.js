// =============================================================
// janela.js: a janela que sobe de baixo (conta, Abrir OS, área do talhão, datas...)
// =============================================================
import { criar, por, animacoesLigadas, pintarBarra } from './util.js';
import { icone } from './icones.js';

// Com uma janela aberta, só ela responde (29/12): a tela de trás (e outra janela que ficou embaixo)
// fica "inerte", então o Tab do teclado e o TalkBack/VoiceOver não saem da janela.
// Chamado ao abrir e ao fechar: a janela de cima é a última aberta que não está fechando.
function soAJanelaDeCimaResponde() {
    const abertas = [...document.querySelectorAll('.fundo-escuro')];
    const deCima = abertas[abertas.length - 1] || null;
    const app = document.querySelector('.app');
    if (app) app.inert = !!deCima;
    for (const fundo of abertas) fundo.inert = fundo !== deCima;
}

// Abre a janela. conteudo = elementos que vão dentro. Devolve { fechar }.
export function abrirJanela({ titulo, conteudo = [], aoFechar } = {}) {
    const quemTinhaFoco = document.activeElement;
    const fundo = criar('div', 'fundo-escuro');
    const janela = criar('section', 'janela');
    janela.setAttribute('role', 'dialog');
    janela.setAttribute('aria-modal', 'true');

    const tituloEl = criar('h2', '', titulo);
    tituloEl.id = 'janela-titulo-' + Date.now();
    janela.setAttribute('aria-labelledby', tituloEl.id);

    const botaoFechar = criar('button', 'botao-icone');
    botaoFechar.type = 'button';
    botaoFechar.setAttribute('aria-label', 'Fechar');
    botaoFechar.append(icone('fechar'));

    por(janela,
        criar('span', 'alca'),
        por(criar('div', 'janela-topo'), tituloEl, botaoFechar),
        conteudo);
    fundo.append(janela);
    document.body.append(fundo);
    soAJanelaDeCimaResponde();
    document.body.classList.add('sem-rolagem');
    pintarBarra();   // a barra de cima do celular escurece junto

    // Fechar: a janela desce e some (sem animação, some na hora). As classes mudam já no começo,
    // então quem procura ".janela" não acha mais esta, e o toque passa para a tela de baixo.
    let fechada = false;
    function fechar() {
        if (fechada || !fundo.isConnected) return;
        fechada = true;
        document.removeEventListener('keydown', tecla);
        const tirar = () => { if (fundo.isConnected) fundo.remove(); };
        // Se foi o dedo que puxou a janela para baixo, ela desce dali mesmo (a animação parte de onde ela está)
        janela.style.animation = '';
        janela.style.transition = '';
        fundo.style.animation = '';
        fundo.style.transition = '';
        if (animacoesLigadas()) {
            fundo.className = 'fundo-saindo';
            janela.className = 'janela-saindo';
            fundo.setAttribute('aria-hidden', 'true');
            fundo.inert = true;
            janela.addEventListener('animationend', evento => { if (evento.target === janela) tirar(); });
            setTimeout(tirar, 400);   // se o navegador não avisar o fim
        } else {
            tirar();
        }
        soAJanelaDeCimaResponde();   // a de baixo (ou a tela) volta a responder
        if (!document.querySelector('.fundo-escuro')) document.body.classList.remove('sem-rolagem');   // outra janela aberta: continua travado
        pintarBarra();
        if (quemTinhaFoco && quemTinhaFoco.focus) quemTinhaFoco.focus();
        if (aoFechar) aoFechar();
    }
    function tecla(evento) { if (evento.key === 'Escape') fechar(); }

    botaoFechar.addEventListener('click', () => fechar());
    fundo.addEventListener('click', evento => { if (evento.target === fundo) fechar(); });   // tocou fora da janela
    arrastarParaFechar(janela, fundo, () => fechar());
    document.addEventListener('keydown', tecla);
    botaoFechar.focus();
    // aberta(): a janela continua na tela (fechando, ela ainda fica uns instantes descendo)
    return { fechar, janela, aberta: () => !fechada && fundo.isConnected };
}

// Arrastar a janela para baixo fecha (23/12), como nos apps do celular: ela acompanha o dedo e o fundo clareia.
// Soltou depois de um terço da altura dela (ou rápido para baixo): fecha. Se não: volta para o lugar.
// Pelo tracinho e pelo título, arrasta sempre; pelo meio, só com a janela rolada até o topo (se não, o dedo rola a lista).
// Campo de digitar não começa o arrastar. O mouse não faz nada: é só o dedo.
function arrastarParaFechar(janela, fundo, fechar) {
    let gesto = null;
    let ignorarClique = false;

    janela.addEventListener('touchstart', evento => {
        gesto = null;
        if (evento.touches.length !== 1) return;
        const alvo = evento.target instanceof Element ? evento.target : null;
        if (alvo && alvo.closest('input, textarea, select, [contenteditable="true"]')) return;
        const toque = evento.touches[0];
        gesto = {
            fase: 'decidindo', x: toque.clientX, y: toque.clientY, dy: 0, velocidade: 0,
            peloTopo: !!(alvo && alvo.closest('.alca, .janela-topo')), ultimoY: toque.clientY, ultimoT: evento.timeStamp
        };
    }, { passive: true });

    janela.addEventListener('touchmove', evento => {
        if (!gesto || gesto.fase === 'nao') return;
        if (evento.touches.length !== 1) { soltar(true); return; }
        const toque = evento.touches[0];
        const dx = toque.clientX - gesto.x;
        const dy = toque.clientY - gesto.y;
        if (gesto.fase === 'decidindo') {
            if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { gesto.fase = 'nao'; return; }   // para o lado: não é com a janela
            if (dy < -6) { gesto.fase = 'nao'; return; }                                           // para cima: é rolagem
            if (dy < 8) return;                                                                     // ainda não deu para saber
            if (!gesto.peloTopo && janela.scrollTop > 0) { gesto.fase = 'nao'; return; }            // a lista está rolada: rola a lista
            gesto.fase = 'arrastando';
            gesto.y = toque.clientY;
            gesto.altura = janela.offsetHeight || 1;
            janela.style.animation = 'none';   // a subida já terminou: daqui em diante quem manda é o dedo
            fundo.style.animation = 'none';
            janela.style.transition = 'none';
            fundo.style.transition = 'none';
        }
        if (evento.cancelable) evento.preventDefault();   // a janela não rola junto
        const dt = evento.timeStamp - gesto.ultimoT;
        if (dt > 0) gesto.velocidade = 0.7 * ((toque.clientY - gesto.ultimoY) / dt) + 0.3 * gesto.velocidade;
        gesto.ultimoY = toque.clientY;
        gesto.ultimoT = evento.timeStamp;
        gesto.dy = Math.max(0, toque.clientY - gesto.y);
        janela.style.transform = `translate3d(0, ${gesto.dy}px, 0)`;
        fundo.style.backgroundColor = `rgba(23, 32, 26, ${(0.5 * (1 - Math.min(1, gesto.dy / gesto.altura))).toFixed(3)})`;
    }, { passive: false });

    janela.addEventListener('touchend', () => soltar(false));
    janela.addEventListener('touchcancel', () => soltar(true));
    janela.addEventListener('click', evento => {   // o toque que vem junto do arrastar não aperta nada
        if (!ignorarClique) return;
        evento.preventDefault();
        evento.stopPropagation();
    }, true);

    function soltar(cancelado) {
        const g = gesto;
        gesto = null;
        if (!g || g.fase !== 'arrastando') return;
        ignorarClique = true;
        setTimeout(() => { ignorarClique = false; }, 400);
        const rapido = g.velocidade > 0.5 && g.dy > 40;
        if (!cancelado && (g.dy > g.altura / 3 || rapido)) { fechar(); return; }
        // Volta para o lugar
        if (animacoesLigadas()) {
            janela.style.transition = 'transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1)';
            fundo.style.transition = 'background-color 0.22s ease';
        }
        janela.style.transform = '';
        fundo.style.backgroundColor = '';
    }
}

// Pergunta com dois botões (no lugar do confirm() do navegador). Devolve uma promessa: true = sim.
export function confirmar({ titulo, texto, sim = 'Sim', nao = 'Cancelar', perigo = false }) {
    return new Promise(resolver => {
        let respondeu = false;
        const responder = valor => { respondeu = true; janela.fechar(); resolver(valor); };
        const botaoSim = criar('button', perigo ? 'botao perigo' : 'botao verde', sim);
        botaoSim.type = 'button';
        const botaoNao = criar('button', 'botao claro', nao);
        botaoNao.type = 'button';
        botaoSim.addEventListener('click', () => responder(true));
        botaoNao.addEventListener('click', () => responder(false));
        const janela = abrirJanela({
            titulo,
            conteudo: [criar('p', 'janela-texto', texto), por(criar('div', 'dois-botoes'), botaoNao, botaoSim)],
            aoFechar: () => { if (!respondeu) resolver(false); }
        });
    });
}

// Escolher um item de uma lista, com busca (centro de custo, operação, equipamento, insumo).
// itens: a lista inteira, ou uma função (texto da busca) → lista (para as listas grandes, que só aparecem ao buscar).
// rotulo/detalhe: o que aparece em cada linha. marcado: tem o sinal de certo. bloqueado: texto do porquê não dá.
export function abrirEscolha({ titulo, dica = 'Buscar', itens, rotulo, detalhe = () => '', marcado = () => false,
    bloqueado = () => '', focarBusca = false, vazio = 'Nada encontrado.', semBusca = '', limite = 80, aoEscolher }) {
    const entrada = criar('input', 'caixa-entrada');
    entrada.type = 'search';
    entrada.autocomplete = 'off';
    entrada.enterKeyHint = 'search';
    entrada.placeholder = dica;
    entrada.setAttribute('aria-label', dica);
    const lista = criar('div', 'opcoes');
    const aviso = criar('p', 'opcoes-aviso');
    aviso.hidden = true;
    const semAcento = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

    function desenhar() {
        const termo = semAcento(entrada.value);
        const todos = typeof itens === 'function'
            ? itens(entrada.value)
            : itens.filter(item => !termo || semAcento(`${rotulo(item)} ${detalhe(item)}`).includes(termo));
        aviso.hidden = true;
        if (!todos.length) {
            lista.replaceChildren(criar('p', 'vazio', termo || typeof itens !== 'function' ? vazio : semBusca));
            return;
        }
        lista.replaceChildren(...todos.slice(0, limite).map(item => {
            const porque = bloqueado(item);
            const botao = criar('button', ['opcao', marcado(item) ? 'marcada' : '', porque ? 'bloqueada' : ''].filter(Boolean).join(' '));
            botao.type = 'button';
            const textos = por(criar('span', 'opcao-textos'), criar('strong', '', rotulo(item)), detalhe(item) || porque ? criar('small', '', porque || detalhe(item)) : null);
            por(botao, textos, marcado(item) ? icone('certo') : null);
            botao.addEventListener('click', () => {
                if (porque) { aviso.textContent = porque; aviso.hidden = false; return; }
                janela.fechar();
                aoEscolher(item);
            });
            return botao;
        }));
        if (todos.length > limite) {
            aviso.textContent = `Mostrando ${limite} de ${todos.length}. Digite mais para achar mais rápido.`;
            aviso.hidden = false;
        }
    }

    entrada.addEventListener('input', desenhar);
    const janela = abrirJanela({ titulo, conteudo: [por(criar('div', 'busca-fixa'), entrada), aviso, lista] });
    desenhar();
    if (focarBusca) entrada.focus();
    return janela;
}
// =============================================================
// telas/abrir-onde.js: Abrir OS · passo 2 — Onde (fazenda, talhões e data)
// =============================================================
// Da programação (pela lista): a fazenda vem fixa da pré ordem e os talhões já vêm marcados
// com a área a realizar. Fora da programação (ou sem a lista): o líder escolhe a fazenda e marca.
import { criar, por, recado, ha, substituirTela, vibrar } from '../util.js';
import { icone } from '../icones.js';
import { abrirJanela, confirmar } from '../janela.js';
import { sessaoAtual } from '../sessao.js';
import * as dados from '../dados.js';
import { situacaoDoTalhao, ordensDaSemana, chaveDaOrdem, seqCurta, seqNaFrase } from '../regras.js';
import * as abertura from '../abertura.js';
import { topoDoPasso, caixaDeOrigem, rodapeDoPasso, hectares, blocoDeData, janelaDeDatas, campoDeArea } from './abrir-comum.js';
import { abrirJustificativa } from './abrir-janela.js';

export function mostrarOnde(tela) {
    const r = abertura.rascunhoAtual();
    if (!r) { substituirTela('#inicio'); return null; }   // abriu o app direto aqui: começa pela Início
    const voltarPara = r.corrigindo ? '#minhas-os/rejeitadas' : r.programacao === 'NÃO' ? '#inicio' : '#abrir/lista';
    const titulo = r.corrigindo ? 'Corrigir OS' : 'Abrir OS';

    if (!dados.temListas()) {
        tela.replaceChildren(por(criar('section', 'pagina passo'), topoDoPasso(2, voltarPara, titulo),
            por(criar('div', 'corpo-passo'), por(criar('div', 'cartao em-breve'),
                por(criar('span', 'em-breve-icone'), icone('semInternet', 'g')),
                criar('strong', '', 'As listas do app ainda não estão neste celular'),
                criar('p', '', 'Conecte à internet e abra o app de novo para baixar as fazendas e os talhões.')))));
        return null;
    }

    const corpo = criar('div', 'corpo-passo');
    const { rodape, total } = rodapeDoPasso({ rotulo: '', valor: '', aoTocar: continuar });
    tela.replaceChildren(por(criar('section', 'pagina passo'), topoDoPasso(2, voltarPara, titulo), corpo, rodape));
    desenhar();
    return null;

    // ---------- Desenho ----------

    // foco: o seletor do que deve ficar com o foco depois de redesenhar (o talhão que o líder tocou, por exemplo)
    function desenhar(foco = null) {
        corpo.replaceChildren();   // limpa e põe de novo (o por() pula o que vier vazio)
        por(corpo,
            caixaDeOrigem(r, { aoEditarJustificativa: r.programacao === 'NÃO' ? editarJustificativa : null }),
            r.faltou.length ? por(criar('p', 'aviso-caixa'), icone('alerta', 'p'), `${r.corrigindo ? 'A OS rejeitada' : 'A pré ordem'} tem ${r.faltou.join(' e ')}, que não ${r.faltou.length > 1 ? 'estão' : 'está'} no cadastro do app.`) : null,
            blocoFazenda(),
            r.fazenda ? blocoTalhoes() : null,
            blocoData());
        const quantos = abertura.talhoesDaOS().length;
        total.replaceChildren(criar('small', '', `${quantos} ${quantos === 1 ? 'talhão' : 'talhões'}`), criar('strong', '', hectares(abertura.areaTotal())));
        if (foco) {
            const alvo = corpo.querySelector(foco);
            if (alvo) alvo.focus();
        }
    }

    // ---------- Fazenda ----------

    // A fazenda é fixa quando veio da pré ordem (a mesma da ordem); se não, o líder pode trocar
    function fazendaFixa() {
        return r.pelaLista && r.fazenda && String(r.fazenda.codigo).trim() === String(r.ordem.fa).trim();
    }

    function blocoFazenda() {
        if (r.fazenda) {
            const tipo = abertura.tipoDaFazenda(r.fazenda) === 'PRÓPRIA' ? 'Própria' : 'Fornecedores';
            let direita;
            if (fazendaFixa()) {
                direita = por(criar('span', 'cadeado'), icone('cadeado', 'p'));
                direita.setAttribute('role', 'img');
                direita.setAttribute('aria-label', 'Fixa: vem da pré ordem');
            } else {
                direita = criar('button', 'botao-pequeno', 'Trocar');
                direita.type = 'button';
                direita.addEventListener('click', trocarFazenda);
            }
            return por(criar('section', 'cartao linha-cartao'),
                por(criar('span', 'linha-icone'), icone('mapa')),
                por(criar('span', 'linha-textos'),
                    criar('small', '', `Fazenda · ${tipo}${fazendaFixa() ? ' · da pré ordem' : ''}`),
                    criar('strong', '', `${r.fazenda.codigo} · ${r.fazenda.nome}`)),
                direita);
        }

        // Ainda sem fazenda: a busca
        const rotulo = criar('label', 'rotulo-campo', 'Fazenda');
        const entrada = criar('input', 'caixa-entrada');
        entrada.id = 'busca-fazenda';
        entrada.type = 'search';
        entrada.autocomplete = 'off';
        entrada.enterKeyHint = 'search';
        entrada.placeholder = 'Código ou nome da fazenda';
        rotulo.htmlFor = entrada.id;
        const resultados = criar('div', 'resultados');
        entrada.addEventListener('input', () => {
            if (!entrada.value.trim()) { resultados.replaceChildren(); return; }
            const achadas = abertura.buscarFazendas(entrada.value);
            resultados.replaceChildren(...(achadas.length ? achadas.map(f => {
                const tipo = abertura.tipoDaFazenda(f) === 'PRÓPRIA' ? 'Própria' : 'Fornecedores';
                const botao = por(criar('button', 'resultado'), criar('strong', '', `${f.codigo} · ${f.nome}`), criar('small', '', tipo));
                botao.type = 'button';
                botao.addEventListener('click', () => { abertura.escolherFazenda(f); desenhar('#digitar-talhoes'); });
                return botao;
            }) : [criar('p', 'vazio', 'Nenhuma fazenda com esse código ou nome.')]));
        });
        return por(criar('section', 'busca-fazenda'), rotulo,
            por(criar('div', 'caixa-com-icone'), icone('busca'), entrada), resultados);
    }

    async function trocarFazenda() {
        if (r.talhoes.length) {
            const sim = await confirmar({ titulo: 'Trocar de fazenda?', texto: 'Os talhões que você marcou saem da OS.', sim: 'Trocar' });
            if (!sim) return;
        }
        abertura.trocarFazenda();
        desenhar('#busca-fazenda');
    }

    // ---------- Talhões ----------

    // Os talhões: a tela não mostra mais a fazenda inteira (fazenda grande virava um rolo).
    // Digita os números (ou escolhe na lista, numa janela) e aqui ficam só os marcados, com a área de cada um.
    function blocoTalhoes() {
        const situacoes = situacoesDaPreOrdem();
        const emOutraOrdem = talhoesDeOutrasOrdens();
        const todos = abertura.talhoesDaFazenda();

        const escolher = criar('button', 'botao-escolher-talhoes');
        escolher.type = 'button';
        por(escolher, icone('grade'), `Escolher na lista (${todos.length} ${todos.length === 1 ? 'talhão' : 'talhões'})`);
        escolher.addEventListener('click', escolherNaLista);

        return por(criar('section', 'bloco-talhoes'),
            por(criar('div', 'bloco-cabeca'), criar('h2', 'rotulo', 'Talhões'), criar('span', 'dica', `${todos.length} na fazenda`)),
            digitarTalhoes(),
            listaDosMarcados(situacoes, emOutraOrdem),
            todos.length ? escolher : criar('p', 'vazio', 'Esta fazenda não tem talhões no cadastro do app.'),
            foraDestaOS(situacoes),
            estadoDaPreOrdem());
    }

    // Pela lista: como está cada talhão da pré ordem (já aberto, em colheita...)
    function situacoesDaPreOrdem() {
        const mapa = new Map();
        if (!r.pelaLista || !fazendaFixa()) return mapa;
        const { fazendas } = dados.listas();
        for (const t of r.ordem.talhoes || []) mapa.set(numero(t.talhao), situacaoDoTalhao(r.ordem, t, fazendas));
        return mapa;
    }

    // O aviso de um talhão marcado: já aberto, em colheita, fora da pré ordem, área diferente, em outra ordem
    function avisoDoMarcado(item, situacao, emOutraOrdem) {
        const rateio = item.num.includes('Rateio');
        const num = rateio ? '6666' : item.num;
        const programado = r.areaProgramada[num];
        if (situacao && situacao.fechado) return `já aberto${situacao.quem ? ' por ' + situacao.quem : ''}`;
        if (situacao && situacao.colhendo) return 'em colheita';
        if (num !== '6666' && r.pelaLista && fazendaFixa() && programado === undefined) return 'fora da pré ordem';
        if (!rateio && programado !== undefined && Math.abs(programado - item.areaParcial) > 0.005) return `na pré ordem: ${hectares(programado)}`;
        return emOutraOrdem.get(num) || '';
    }

    // A lista dos marcados: número, área (parcial ou inteiro) e o aviso. Tocar muda a área; o X tira.
    function listaDosMarcados(situacoes, emOutraOrdem) {
        const marcados = abertura.talhoesDaOS();
        if (!marcados.length) {
            return criar('p', 'vazio-detalhe', 'Nenhum talhão marcado. Digite os números acima ou escolha na lista.');
        }
        // Mostra sempre todos os marcados (o Kaique não quer nada escondido)
        const linhas = marcados.map(item => {
            const rateio = item.num.includes('Rateio');
            const num = rateio ? '6666' : item.num;
            const aviso = avisoDoMarcado(item, situacoes.get(num), emOutraOrdem);
            const detalhe = rateio
                ? `carreador · rateio ${item.isParcial ? '(área digitada)' : 'proporcional'}`
                : (item.isParcial ? `de ${hectares(item.maxArea)} · parcial` : 'talhão inteiro');

            const abrir = criar('button', 'marcado-abrir');
            abrir.type = 'button';
            abrir.dataset.num = num;
            por(abrir,
                criar('span', item.isParcial || rateio ? 'marcado-num parcial' : 'marcado-num', num),
                por(criar('span', 'marcado-textos'),
                    criar('b', '', hectares(item.areaParcial)),
                    criar('small', '', detalhe),
                    aviso ? criar('small', 'aviso', aviso) : null),
                icone('lapis', 'p'));
            abrir.setAttribute('aria-label', `Talhão ${num}: ${hectares(item.areaParcial).replace(' ha', ' hectares')}, ${detalhe}${aviso ? ', ' + aviso : ''}. Toque para mudar a área`);
            abrir.addEventListener('click', () => (rateio ? editarCarreador() : editarArea(num, aviso)));

            const tirar = criar('button', 'marcado-tirar');
            tirar.type = 'button';
            tirar.setAttribute('aria-label', `Tirar o talhão ${num}`);
            tirar.append(icone('fechar'));
            tirar.addEventListener('click', () => {
                if (rateio) abertura.ajustarCarreador(null);
                abertura.alternarTalhao(num);
                desenhar('#digitar-talhoes');
            });
            return por(criar('div', 'marcado'), abrir, tirar);
        });
        return por(criar('div', 'cartao lista-marcados'), ...linhas);
    }

    // Pela lista: os talhões da pré ordem que não podem entrar agora (já abertos ou em colheita)
    function foraDestaOS(situacoes) {
        const fora = [...situacoes.entries()].filter(([num, s]) => (s.fechado || s.colhendo) && !abertura.estaMarcado(num));
        if (!fora.length) return null;
        const texto = fora.map(([num, s]) => `${num} (${s.fechado ? `já aberto${s.quem ? ' por ' + s.quem : ''}` : 'em colheita'})`).join(' · ');
        return por(criar('p', 'nota-pre'), icone('info', 'p'), `Da pré ordem, fora desta OS: ${texto}`);
    }

    // A janela com a fazenda inteira: toca para marcar ou desmarcar (a área parcial muda depois, na lista)
    function escolherNaLista() {
        const situacoes = situacoesDaPreOrdem();
        const emOutraOrdem = talhoesDeOutrasOrdens();
        const grade = criar('div', 'grade-talhoes compacta na-janela');
        const pronto = criar('button', 'botao verde');
        pronto.type = 'button';

        function desenharGrade(foco = null) {
            grade.replaceChildren(...abertura.talhoesDaFazenda().map(t => {
                const num = numero(t.talhao);
                const item = abertura.marcado(num);
                const s = situacoes.get(num);
                const fora = !item && s && (s.fechado || s.colhendo);
                const classes = ['talhao'];
                if (item) classes.push('sel');
                if (item && item.isParcial) classes.push('parcial');
                if (fora) classes.push('apagado');
                if (emOutraOrdem.has(num) && !fora) classes.push('com-aviso');
                const linha = fora ? (s.fechado ? 'já aberto' : 'em colheita')
                    : num === '6666' ? 'carreador' : `${ha(item ? item.areaParcial : parseFloat(t.area) || 0)} ha`;
                const botao = criar('button', 'talhao-marcar');
                botao.type = 'button';
                botao.dataset.num = num;
                botao.setAttribute('aria-pressed', String(!!item));
                botao.setAttribute('aria-label', `Talhão ${num}, ${linha}${emOutraOrdem.has(num) ? ', ' + emOutraOrdem.get(num) : ''}`);
                por(botao, criar('span', 'num', num), criar('span', 'area', linha));
                botao.addEventListener('click', () => { abertura.alternarTalhao(num); desenharGrade(num); });
                return por(criar('div', classes.join(' ')), botao);
            }));
            const quantos = abertura.talhoesDaOS().length;
            pronto.textContent = quantos ? `Pronto · ${quantos} ${quantos === 1 ? 'talhão' : 'talhões'} · ${hectares(abertura.areaTotal())}` : 'Pronto';
            if (foco) {
                const alvo = grade.querySelector(`[data-num="${foco}"]`);
                if (alvo) alvo.focus();
            }
        }

        desenharGrade();
        // O que é a bolinha laranja (28/12): só aparece quando alguma peça tem
        const legenda = grade.querySelector('.com-aviso')
            ? por(criar('p', 'legenda-bolinha'), criar('span', 'bolinha-laranja'), criar('span', '', r.pelaLista
                ? 'Bolinha laranja: o talhão também está em outra ordem da programação. Depois de marcar, a lista dos marcados mostra qual.'
                : 'Bolinha laranja: o talhão está numa ordem da programação. Depois de marcar, a lista dos marcados mostra qual.'))
            : null;
        const janela = abrirJanela({
            titulo: `Talhões da fazenda ${r.fazenda.codigo}`,
            conteudo: [criar('p', 'janela-texto', 'Toque para marcar ou desmarcar. A área parcial você muda depois, na lista dos marcados.'),
                legenda, grade, por(criar('div', 'rodape-janela'), pronto)],
            aoFechar: () => desenhar('.botao-escolher-talhoes')
        });
        pronto.addEventListener('click', () => janela.fechar());
    }

    // Talhões desta fazenda que estão em outra ordem da programação: avisa na peça (não bloqueia)
    function talhoesDeOutrasOrdens() {
        const mapa = new Map();
        const guardada = dados.programacao(sessaoAtual().cracha);
        if (!guardada) return mapa;
        const desta = chaveDaOrdem(r.ordem);
        for (const o of ordensDaSemana(guardada.dados)) {
            if ((r.ordem && chaveDaOrdem(o) === desta) || String(o.fa).trim() !== String(r.fazenda.codigo).trim()) continue;
            const texto = r.pelaLista ? `outra ordem${o.seq ? ' · ' + seqCurta(o.seq) : ''}` : (o.seq ? `na ${seqNaFrase(o.seq)} da programação` : 'na programação');
            for (const t of o.talhoes || []) if (!mapa.has(numero(t.talhao))) mapa.set(numero(t.talhao), texto);
        }
        return mapa;
    }

    // O campo de digitar, para quem prefere: "1-9, 12" marca de uma vez
    function digitarTalhoes() {
        const entrada = criar('input', 'caixa-entrada');
        entrada.id = 'digitar-talhoes';
        entrada.inputMode = 'numeric';
        entrada.autocomplete = 'off';
        entrada.enterKeyHint = 'done';
        entrada.placeholder = 'Digite os talhões (ex.: 1-9, 12)';
        entrada.setAttribute('aria-label', 'Digitar talhões, por exemplo 1-9, 12');
        const marcar = criar('button', 'botao-pequeno', 'Marcar');
        marcar.type = 'button';
        const fazer = () => {
            if (!entrada.value.trim()) { entrada.focus(); return; }
            const naoTem = abertura.marcarPorTexto(entrada.value);
            if (naoTem.length) recado(`A fazenda não tem ${naoTem.length > 1 ? 'os talhões' : 'o talhão'} ${naoTem.join(', ')}.`);
            entrada.value = '';
            desenhar('#digitar-talhoes');
        };
        marcar.addEventListener('click', fazer);
        entrada.addEventListener('keydown', evento => { if (evento.key === 'Enter') { evento.preventDefault(); fazer(); } });
        return por(criar('div', 'digitar'), entrada, marcar);
    }

    // Embaixo da lista: igual à pré ordem, o que mudou e o que fica para depois
    function estadoDaPreOrdem() {
        if (!fazendaFixa()) return null;
        const comparacao = abertura.comparacaoDosTalhoes();
        if (!comparacao) return null;
        const partes = [];
        if (!comparacao.mudancas.length) {
            partes.push(por(criar('p', 'estado-pre igual'), icone('certo', 'p'), comparacao.paraDepois.length ? 'O que está marcado é igual à pré ordem' : 'Igual à pré ordem'));
        } else {
            partes.push(por(criar('div', 'estado-pre mudou'),
                por(criar('p', ''), icone('alerta', 'p'), 'Você mudou a pré ordem'),
                por(criar('ul', ''), ...comparacao.mudancas.map(m => criar('li', '', m.tipo === 'a mais'
                    ? `Talhão ${m.num} a mais (${hectares(m.depois)})`
                    : `Talhão ${m.num}: ${ha(m.antes)} → ${hectares(m.depois)}`)))));
        }
        if (comparacao.paraDepois.length) {
            partes.push(por(criar('p', 'estado-pre depois'), icone('calendario', 'p'),
                `Fica para depois: ${comparacao.paraDepois.length > 1 ? 'talhões' : 'talhão'} ${comparacao.paraDepois.join(', ')} (${hectares(comparacao.areaParaDepois)})`));
        }
        return por(criar('div', 'estado-pre-caixa'), ...partes);
    }

    // ---------- Área do talhão (parcial) ----------

    function editarArea(num, aviso = '') {
        const t = abertura.marcado(num);
        if (!t) return;
        const programado = r.areaProgramada[num];
        const { entrada, bloco } = campoDeArea('area-talhao', 'Área a realizar', t.areaParcial);
        const info = criar('p', 'janela-texto', `O talhão tem ${hectares(t.maxArea)}.${programado !== undefined ? ` Na pré ordem: ${hectares(programado)}.` : ''}`);
        const avisoEl = aviso && !/^na pré ordem/.test(aviso) ? por(criar('p', 'aviso-caixa'), icone('alerta', 'p'), aviso.charAt(0).toUpperCase() + aviso.slice(1) + '.') : null;
        const erro = criar('p', 'erro');
        erro.hidden = true;
        const inteiro = criar('button', 'botao claro', 'Talhão inteiro');
        inteiro.type = 'button';
        const salvar = criar('button', 'botao verde', 'Salvar');
        salvar.type = 'button';
        const tirar = criar('button', 'botao-texto perigo', 'Desmarcar o talhão');
        tirar.type = 'button';
        entrada.addEventListener('input', () => { erro.hidden = true; });
        const janela = abrirJanela({ titulo: `Talhão ${num}`, conteudo: [info, avisoEl, bloco, erro, por(criar('div', 'dois-botoes'), inteiro, salvar), tirar] });
        entrada.focus();
        entrada.select();
        const fim = () => { janela.fechar(); desenhar(abertura.marcado(num) ? `[data-num="${num}"]` : '#digitar-talhoes'); };
        inteiro.addEventListener('click', () => { abertura.mudarArea(num, t.maxArea); fim(); });
        salvar.addEventListener('click', () => {
            const valor = lerNumero(entrada.value);
            if (!(valor > 0)) { erro.textContent = 'Digite uma área maior que zero.'; erro.hidden = false; entrada.focus(); return; }
            if (valor > t.maxArea + 0.001) { erro.textContent = `O talhão tem ${hectares(t.maxArea)}. Digite até isso, ou toque em "Talhão inteiro".`; erro.hidden = false; entrada.focus(); return; }
            abertura.mudarArea(num, valor);
            fim();
        });
        entrada.addEventListener('keydown', evento => { if (evento.key === 'Enter') { evento.preventDefault(); salvar.click(); } });   // sem o preventDefault, o Enter "tocava" no talhão que fica com o foco depois
        tirar.addEventListener('click', () => { abertura.alternarTalhao(num); fim(); });
    }

    // Carreador no rateio: a área proporcional aos talhões marcados, ou digitada à mão
    function editarCarreador() {
        const rateio = abertura.carreadorRateado();
        if (!rateio) return;
        const { entrada, bloco } = campoDeArea('area-carreador', 'Área do carreador', rateio.areaParcial);
        const info = criar('p', 'janela-texto', `Proporcional aos talhões marcados: ${hectares(rateio.proporcional)}. O carreador tem ${hectares(rateio.maxArea)}.`);
        const erro = criar('p', 'erro');
        erro.hidden = true;
        const proporcional = criar('button', 'botao claro', 'Proporcional');
        proporcional.type = 'button';
        const salvar = criar('button', 'botao verde', 'Salvar');
        salvar.type = 'button';
        const tirar = criar('button', 'botao-texto perigo', 'Tirar o carreador');
        tirar.type = 'button';
        entrada.addEventListener('input', () => { erro.hidden = true; });
        const janela = abrirJanela({ titulo: 'Carreador (6666)', conteudo: [info, bloco, erro, por(criar('div', 'dois-botoes'), proporcional, salvar), tirar] });
        entrada.focus();
        entrada.select();
        const fim = () => { janela.fechar(); desenhar(abertura.carreadorRateado() ? '[data-num="6666"]' : '#digitar-talhoes'); };
        proporcional.addEventListener('click', () => { abertura.ajustarCarreador(null); fim(); });
        salvar.addEventListener('click', () => {
            const valor = lerNumero(entrada.value);
            if (!(valor >= 0)) { erro.textContent = 'Digite a área do carreador.'; erro.hidden = false; entrada.focus(); return; }
            if (valor > rateio.maxArea + 0.001) { erro.textContent = `O carreador tem ${hectares(rateio.maxArea)}. Digite até isso.`; erro.hidden = false; entrada.focus(); return; }
            abertura.ajustarCarreador(valor);
            fim();
        });
        entrada.addEventListener('keydown', evento => { if (evento.key === 'Enter') { evento.preventDefault(); salvar.click(); } });
        tirar.addEventListener('click', () => { abertura.ajustarCarreador(null); abertura.alternarTalhao(6666); fim(); });
    }

    // ---------- Data de execução ----------

    function blocoData() {
        return blocoDeData({ inicio: r.dataInicio, fim: r.dataFim, aoMudar: editarDatas });
    }

    function editarDatas() {
        janelaDeDatas({
            inicio: r.dataInicio,
            fim: r.dataFim,
            texto: 'Quando a operação vai ser feita. Se for num dia só, deixe as duas datas iguais.',
            aoSalvar: (inicio, fim) => { r.dataInicio = inicio; r.dataFim = fim; desenhar(); }
        });
    }

    // ---------- Justificativa (fora da programação) ----------

    function editarJustificativa() {
        abrirJustificativa({ inicial: r.justificativa, aoConfirmar: texto => { r.justificativa = texto; desenhar(); } });
    }

    // ---------- Continuar ----------

    function continuar() {
        const problema = abertura.conferir('onde');
        if (!problema) { location.hash = '#abrir/operacao'; return; }
        vibrar('erro');
        recado(problema.mensagem);
        const alvo = corpo.querySelector(problema.campo === 'fazenda' ? '#busca-fazenda' : '#digitar-talhoes');
        if (alvo) alvo.focus();
    }
}

const numero = talhao => String(parseInt(talhao, 10));


// "1.234,5" ou "6,5" ou "6.5" → número (o que o líder digitou na área)
function lerNumero(texto) {
    const t = String(texto).trim();
    return parseFloat(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
}
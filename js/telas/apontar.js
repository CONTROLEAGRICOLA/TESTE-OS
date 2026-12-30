// =============================================================
// telas/apontar.js: Apontar — o que o líder fez numa OS aberta (e se a OS termina)
// =============================================================
// Na Início, "Apontar" abre a janela "Qual OS você vai apontar?" com as OS abertas dele.
// Tocar numa OS abre a tela Apontar (#apontar), já preenchida como no app de hoje: os talhões que
// faltam (os já apontados saem da lista), a data, os equipamentos, os insumos e o PEA.
// No Enviar, a pergunta "A OS termina com este apontamento?" decide se vai como APONTAMENTO ou ENCERRAMENTO.
import { criar, por, recado, ha, lerData, frase, emLista, quandoFoi, substituirTela, voltarParaAba, vibrar } from '../util.js';
import { esqueleto } from '../esqueleto.js';
import { icone } from '../icones.js';
import { abrirJanela, abrirEscolha } from '../janela.js';
import { sessaoAtual } from '../sessao.js';
import * as dados from '../dados.js';
import * as servidor from '../servidor.js';
import { montarGrupos, dataDe, LANCADA, REJEITADA } from '../regras.js';
import { buscarEquipamentos, buscarInsumos, lerNumero, terminar } from '../abertura.js';
import * as apontamento from '../apontamento.js';
import { guardarNaFila } from '../fila.js';
import { topoDaTela, hectares, blocoDeData, janelaDeDatas, campoDeArea, caixaDaCorrecao } from './abrir-comum.js';

const FOLGA = 0.001;

// "OS 11376" (ou "OS 11038 · 11052"); sem número ainda, o código provisório
export function numeroDaOS(abertura) {
    return abertura.codigoOS ? `OS ${String(abertura.codigoOS).replace(/;/g, ' · ')}` : abertura.codigoTemp;
}

// "hoje", "ontem" ou "seg 21/12"
const quando = texto => quandoFoi(texto);

// 1 → "1,00"; 0.0862 → "0,086" (a dose que sai da conta)
function numeroDaDose(valor) {
    return (Number(valor) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
}

// A barra do quanto já foi apontado: o lançado (verde) e o que ainda está em análise ou no celular (verde claro)
// (Minhas OS e o detalhe da OS usam a mesma)
export function barraDaOS(previsto, lancado, aguardando) {
    const pct = valor => (previsto > 0 ? Math.max(0, Math.min(100, valor / previsto * 100)) : 0);
    const feito = criar('span', 'feito');
    feito.style.width = pct(lancado) + '%';
    const analise = criar('span', 'analise');
    analise.style.width = Math.min(100 - pct(lancado), pct(aguardando)) + '%';
    const barra = por(criar('span', 'barra-os'), feito, analise);
    barra.setAttribute('aria-hidden', 'true');
    return barra;
}

// =============================================================
// A janela da Início: qual OS apontar
// =============================================================
export function abrirQualOS() {
    const sessao = sessaoAtual();
    if (!sessao) return;
    const texto = criar('p', 'janela-texto');
    const lista = criar('div', 'lista-os');
    const { fechar, aberta } = abrirJanela({ titulo: 'Qual OS você vai apontar?', conteudo: [texto, lista] });
    let escolhendo = false;

    // As OS lançadas e ainda abertas (as mesmas do "Abertas" da Início)
    const abertas = () => montarGrupos(dados.minhasOS(sessao.cracha), dados.canceladasVistas(sessao.cracha)).andamento;

    function desenharLista() {
        const itens = abertas();
        const buscando = !!dados.buscaDeOSEmAndamento(sessao.cracha);
        lista.replaceChildren(...itens.map(cartaoDaOS));
        if (itens.length) {
            texto.textContent = itens.length === 1 ? 'Sua OS aberta' : `Suas ${itens.length} OS abertas`;
        } else if (buscando) {
            texto.textContent = 'Buscando as suas OS...';
            lista.append(esqueleto('cartao', 2, 'Buscando as suas OS...'));   // os cartões chegando
        } else if (!dados.jaTemMinhasOS(sessao.cracha)) {
            texto.textContent = 'As suas OS ainda não estão neste celular.';
            lista.append(criar('p', 'vazio-detalhe', 'Conecte à internet e abra a Início de novo para buscar.'));
        } else {
            texto.textContent = 'Você não tem OS aberta para apontar.';
            lista.append(criar('p', 'vazio-detalhe', 'A OS aparece aqui depois que o controle lança a abertura.'));
        }
    }

    function cartaoDaOS(item) {
        const a = item.abertura;
        const ja = item.feito + item.aguardando;
        const pct = item.previsto > 0 ? Math.min(100, Math.round(ja / item.previsto * 100)) : 0;
        const validos = item.apontamentos.filter(f => f.status_aprovacao !== REJEITADA);
        let direita;
        if (item.encerramentoPendente) direita = criar('span', 'aviso', 'encerramento em análise');
        else if (item.aguardando > FOLGA) direita = criar('span', '', `${ha(item.aguardando)} ha em análise`);
        else if (validos.length) direita = criar('span', '', ['último apontamento', quando(dataDe(validos[validos.length - 1]))].filter(Boolean).join(' '));
        else direita = criar('span', '', ['aberta', quando(dataDe(a))].filter(Boolean).join(' '));

        const botao = criar('button', 'cartao-os');
        botao.type = 'button';
        botao.dataset.os = a.codigoTemp;
        botao.setAttribute('aria-label', `${numeroDaOS(a)}, ${a.descricao_fazenda || a.fa_codigo}, ${a.operacao || ''}: ${pct}% apontado`);
        por(botao,
            por(criar('span', 'cartao-os-textos'),
                por(criar('span', 'os-topo'), criar('strong', '', `${numeroDaOS(a)} · ${a.descricao_fazenda || a.fa_codigo}`), criar('b', '', `${pct}%`)),
                criar('span', 'os-op', a.operacao || ''),
                barraDaOS(item.previsto, item.feito, item.aguardando),
                por(criar('span', 'os-numeros'), criar('span', '', `${ha(ja)} de ${ha(item.previsto)} ha`), direita)),
            icone('seta'));
        botao.addEventListener('click', () => escolher(item, botao));
        return botao;
    }

    async function escolher(item, botao) {
        if (escolhendo) return;
        let atual = item;
        const busca = dados.buscaDeOSEmAndamento(sessao.cracha);
        if (busca) {
            // A lista nova está chegando: espera, para a conta do que já foi apontado usar a atualizada
            escolhendo = true;
            const roda = icone('carregando');
            roda.classList.add('girando');
            botao.lastChild.replaceWith(roda);
            botao.setAttribute('aria-busy', 'true');
            try { await busca; } catch (erro) { /* não deu: fica a lista guardada no celular */ }
            escolhendo = false;
            if (!aberta()) return;
            atual = abertas().find(i => i.abertura.codigoTemp === item.abertura.codigoTemp);
            if (!atual) { recado('Esta OS não está mais aberta.'); desenharLista(); return; }
        }
        apontamento.comecar({ abertura: atual.abertura, lista: dados.minhasOS(sessao.cracha) });
        fechar();
        location.hash = '#apontar';
    }

    desenharLista();
    // A Início pode estar buscando as OS agora: quando chegar, a lista se atualiza
    const busca = dados.buscaDeOSEmAndamento(sessao.cracha);
    if (busca) {
        const redesenhar = () => { if (aberta() && !escolhendo) desenharLista(); };
        busca.then(redesenhar, redesenhar);
    }
}

// =============================================================
// Apontar uma OS já escolhida (o botão Apontar de Minhas OS, do detalhe e do sino)
// =============================================================
// Espera a busca das OS que estiver chegando (a conta do que já foi apontado usa a lista nova).
// botao: o botão tocado (fica girando enquanto espera)
export async function apontarNaOS(codigoDaAbertura, botao = null) {
    const sessao = sessaoAtual();
    if (!sessao) return;
    const busca = dados.buscaDeOSEmAndamento(sessao.cracha);
    if (busca) {
        if (botao) {
            if (botao.getAttribute('aria-busy') === 'true') return;
            botao.setAttribute('aria-busy', 'true');
            botao.disabled = true;
            const roda = icone('carregando', 'p');
            roda.classList.add('girando');
            botao.prepend(roda);
        }
        try { await busca; } catch (erro) { /* não deu: fica a lista guardada no celular */ }
        if (botao && !botao.isConnected) return;   // o líder já foi para outra tela
    }
    const item = montarGrupos(dados.minhasOS(sessao.cracha), dados.canceladasVistas(sessao.cracha)).andamento
        .find(i => i.abertura.codigoTemp === codigoDaAbertura);
    if (!item) {
        if (botao) { botao.disabled = false; botao.removeAttribute('aria-busy'); const roda = botao.querySelector('.girando'); if (roda) roda.remove(); }
        recado('Esta OS não está mais aberta.');
        return;
    }
    apontamento.comecar({ abertura: item.abertura, lista: dados.minhasOS(sessao.cracha) });
    location.hash = '#apontar';
}

// =============================================================
// A tela Apontar
// =============================================================
export function mostrarApontar(tela) {
    const r = apontamento.rascunhoAtual();
    if (!r) { substituirTela('#inicio'); return null; }   // abriu o app direto aqui: começa pela Início
    const a = r.abertura;
    const corrigindo = r.corrigindo || null;   // corrigindo um apontamento rejeitado (parte 4)
    const nomeDoRejeitado = corrigindo && corrigindo.encerrava ? 'o encerramento rejeitado' : 'o apontamento rejeitado';
    const topo = () => topoDaTela(corrigindo ? 'Corrigir apontamento' : 'Apontar', corrigindo ? '#minhas-os/rejeitadas' : '#inicio', criar('span', 'passo-conta', numeroDaOS(a)));

    // Sem as listas (ou sem a fazenda da OS nelas) não dá para saber os talhões
    if (!dados.temListas() || !r.fazenda) {
        const semListas = !dados.temListas();
        tela.replaceChildren(por(criar('section', 'pagina passo'), topo(),
            por(criar('div', 'corpo-passo'), por(criar('div', 'cartao em-breve'),
                por(criar('span', 'em-breve-icone'), icone(semListas ? 'semInternet' : 'alerta', 'g')),
                criar('strong', '', semListas ? 'As listas do app ainda não estão neste celular'
                    : a.fa_codigo ? `A fazenda ${a.fa_codigo} não está nas listas do app` : 'Esta OS foi aberta sem fazenda'),
                criar('p', '', semListas
                    ? 'Conecte à internet e abra o app de novo para baixar as fazendas e os talhões.'
                    : a.fa_codigo ? 'Toque em Atualizar, no topo da Início, e tente de novo.'
                        : 'Para apontar, o controle precisa pôr a fazenda na OS.')))));
        return null;
    }

    const corpo = criar('div', 'corpo-passo');
    const total = criar('span', 'rodape-total');
    const botaoEnviar = criar('button', 'botao verde botao-enviar');
    botaoEnviar.type = 'button';
    botaoEnviar.addEventListener('click', enviar);
    const rodape = por(criar('footer', 'passo-rodape'), total, botaoEnviar);
    let enviando = false;
    tela.replaceChildren(por(criar('section', 'pagina passo'), topo(), corpo, rodape));
    desenhar();
    desenharBotao();
    return null;

    // ---------- Desenho ----------

    // foco: o seletor do que deve ficar com o foco depois de redesenhar
    function desenhar(foco = null) {
        corpo.replaceChildren();
        por(corpo,
            corrigindo ? caixaDaCorrecao(corrigindo, `Corrigindo ${nomeDoRejeitado}`) : null,
            resumoDaOS(),
            r.naoCabem && r.naoCabem.length ? por(criar('p', 'aviso-caixa'), icone('alerta', 'p'), r.naoCabem.length > 1
                ? `Os talhões ${emLista(r.naoCabem)} já foram 100% apontados em outros apontamentos desta OS e saíram da correção.`
                : `O talhão ${r.naoCabem[0]} já foi 100% apontado em outro apontamento desta OS e saiu da correção.`) : null,
            r.faltou.length ? por(criar('p', 'aviso-caixa'), icone('alerta', 'p'),
                `A OS tem ${r.faltou.length > 1 ? 'os talhões' : 'o talhão'} ${emLista(r.faltou)}, que não ${r.faltou.length > 1 ? 'estão' : 'está'} no cadastro do app.`) : null,
            blocoTalhoes(),
            blocoDeData({ inicio: r.dataInicio, fim: r.dataFim, aoMudar: editarDatas }),
            blocoEquipamentos(),
            blocoInsumos(),
            campoPEA(),
            campoObservacao());
        const quantos = apontamento.talhoesMarcados().length;
        total.replaceChildren(
            criar('small', '', quantos ? `${quantos} ${quantos === 1 ? 'talhão' : 'talhões'}` : 'Nenhum talhão'),
            criar('strong', '', hectares(apontamento.areaTotal())));
        if (foco) {
            const alvo = corpo.querySelector(foco);
            if (alvo) alvo.focus();
        }
    }

    function desenharBotao() {
        botaoEnviar.disabled = enviando;
        botaoEnviar.replaceChildren();
        if (enviando) {
            const roda = icone('carregando');
            roda.classList.add('girando');
            por(botaoEnviar, roda, 'Enviando...');
        } else {
            por(botaoEnviar, icone('enviar'), corrigindo ? 'Enviar a correção' : 'Enviar');
        }
    }

    // A OS em cima: fazenda, operação e quanto já foi apontado
    function resumoDaOS() {
        const soma = lista => lista.reduce((s, o) => s + (parseFloat(o.area_total) || 0), 0);
        const lancado = soma(r.anteriores.filter(o => o.status_aprovacao === LANCADA));
        const ja = soma(r.anteriores);
        const aguardando = ja - lancado;
        const previsto = parseFloat(a.area_total) || 0;
        const pct = previsto > 0 ? Math.min(100, Math.round(ja / previsto * 100)) : 0;
        const ultimo = r.anteriores.slice().sort((x, y) => lerData(dataDe(y)) - lerData(dataDe(x)))[0];
        const quandoTexto = ultimo ? ['último', quando(dataDe(ultimo))].filter(Boolean).join(' ') : ['aberta', quando(dataDe(a))].filter(Boolean).join(' ');
        const linha = `${ha(ja)} de ${ha(previsto)} ha já apontados · ${aguardando > FOLGA ? `${ha(aguardando)} em análise` : quandoTexto}`;
        return por(criar('section', 'cartao resumo-os'),
            por(criar('span', 'os-topo'), criar('strong', '', `${r.fazenda.codigo} · ${r.fazenda.nome}`), criar('b', '', `${pct}%`)),
            criar('span', 'os-op', a.operacao || ''),
            barraDaOS(previsto, lancado, aguardando),
            criar('span', 'os-numeros', linha));
    }

    // ---------- Talhões ----------

    function blocoTalhoes() {
        const naOS = r.daOS.size;
        const faltam = apontamento.quantosFaltam();
        const feitos = apontamento.feitosAgora();
        const escolher = criar('button', 'botao-escolher-talhoes');
        escolher.type = 'button';
        por(escolher, icone('grade'), `Escolher na lista (${faltam} ${faltam === 1 ? 'talhão que falta' : 'talhões que faltam'})`);
        escolher.addEventListener('click', escolherNaLista);
        return por(criar('section', 'bloco-talhoes'),
            por(criar('div', 'bloco-cabeca'), criar('h2', 'rotulo', 'O que você fez'), criar('span', 'dica', `${naOS} ${naOS === 1 ? 'talhão' : 'talhões'} na OS`)),
            feitos.length ? por(criar('p', 'nota-pre nota-feitos'), icone('certo', 'p'), feitos.length === 1
                ? `Talhão ${feitos[0]} já 100% apontado nesta OS (saiu da lista)`
                : `Talhões ${emLista(feitos)} já 100% apontados nesta OS (saíram da lista)`) : null,
            digitarTalhoes(),
            listaDosMarcados(),
            faltam ? escolher : null);
    }

    function digitarTalhoes() {
        const entrada = criar('input', 'caixa-entrada');
        entrada.id = 'digitar-talhoes';
        entrada.inputMode = 'numeric';
        entrada.autocomplete = 'off';
        entrada.enterKeyHint = 'done';
        entrada.placeholder = 'Digite os talhões (ex.: 7, 8)';
        entrada.setAttribute('aria-label', 'Digitar talhões, por exemplo 7, 8');
        const marcar = criar('button', 'botao-pequeno', 'Marcar');
        marcar.type = 'button';
        const fazer = () => {
            if (!entrada.value.trim()) { entrada.focus(); return; }
            const { naoTem, completos } = apontamento.marcarPorTexto(entrada.value);
            const avisos = [];
            if (naoTem.length) avisos.push(`A fazenda não tem ${naoTem.length > 1 ? 'os talhões' : 'o talhão'} ${emLista(naoTem)}.`);
            if (completos.length) {
                avisos.push(completos.length > 1
                    ? `Os talhões ${emLista(completos)} já foram 100% apontados nesta OS.`
                    : `O talhão ${completos[0]} já foi 100% apontado nesta OS.`);
            }
            if (avisos.length) recado(avisos.join(' '));
            entrada.value = '';
            desenhar('#digitar-talhoes');
        };
        marcar.addEventListener('click', fazer);
        entrada.addEventListener('keydown', evento => { if (evento.key === 'Enter') { evento.preventDefault(); fazer(); } });
        return por(criar('div', 'digitar'), entrada, marcar);
    }

    // Os marcados: o número, a área, de onde ela veio e o aviso. Tocar muda a área; o X tira.
    function listaDosMarcados() {
        const itens = apontamento.talhoesMarcados();
        if (!itens.length) {
            return criar('p', 'vazio-detalhe', !r.daOS.size ? 'Nenhum talhão marcado. Digite os números dos talhões que você fez.'
                : apontamento.quantosFaltam() ? 'Nenhum talhão marcado. Digite os números acima ou escolha na lista.'
                    : 'Todos os talhões desta OS já foram apontados. Se a OS terminou, peça ao controle para encerrar.');
        }
        return por(criar('div', 'cartao lista-marcados'), ...itens.map(linhaDoTalhao));
    }

    function detalheDo(t) {
        const de = `de ${hectares(t.areaFisica)}`;
        if (Math.abs(t.areaParcial - t.areaFisica) <= FOLGA) return 'talhão inteiro';
        if (!t.foraDaOS && !t.alemDaOS && Math.abs(t.areaParcial - t.padrao) <= FOLGA) {
            return `${(r.apontado[t.num] || 0) > FOLGA ? 'o que falta' : 'aberto na OS'} · ${de}`;
        }
        return `parcial · ${de}`;
    }

    function linhaDoTalhao(item) {
        const rateio = item.num.includes('Rateio');
        const num = rateio ? '6666' : item.num;
        const antes = r.apontado[num] || 0;
        const detalhe = rateio ? `carreador · rateio ${item.isParcial ? '(área digitada)' : 'proporcional'}` : detalheDo(item);
        const parcial = rateio || item.areaParcial < item.areaFisica - FOLGA;
        const aviso = rateio ? '' : item.foraDaOS ? 'fora desta OS' : item.alemDaOS ? `a OS abriu ${hectares(r.daOS.get(num))}, já apontados` : '';

        const abrir = criar('button', 'marcado-abrir');
        abrir.type = 'button';
        abrir.dataset.num = num;
        por(abrir,
            criar('span', parcial ? 'marcado-num parcial' : 'marcado-num', num),
            por(criar('span', 'marcado-textos'),
                criar('b', '', hectares(item.areaParcial)),
                criar('small', '', detalhe),
                !rateio && antes > FOLGA ? criar('small', '', `${hectares(antes)} já apontado antes`) : null,
                aviso ? criar('small', 'aviso', aviso) : null),
            icone('lapis', 'p'));
        abrir.setAttribute('aria-label', `Talhão ${num}: ${hectares(item.areaParcial).replace(' ha', ' hectares')}, ${detalhe}${aviso ? ', ' + aviso : ''}. Toque para mudar a área`);
        abrir.addEventListener('click', () => (rateio ? editarCarreador() : editarArea(num)));

        const tirar = criar('button', 'marcado-tirar');
        tirar.type = 'button';
        tirar.setAttribute('aria-label', `Tirar o talhão ${num}`);
        tirar.append(icone('fechar'));
        tirar.addEventListener('click', () => { apontamento.tirar(num); desenhar('#digitar-talhoes'); });
        return por(criar('div', 'marcado'), abrir, tirar);
    }

    // A janela com os talhões da OS, para marcar tocando
    function escolherNaLista() {
        const grade = criar('div', 'grade-talhoes compacta na-janela');
        const pronto = criar('button', 'botao verde');
        pronto.type = 'button';

        function desenharGrade(foco = null) {
            grade.replaceChildren(...apontamento.talhoesDaOS().map(num => {
                const item = apontamento.marcado(num);
                const estado = apontamento.estadoDoTalhao(num);
                const carreador = num === '6666' && r.tinhaCarreador;
                const apagado = !item && estado.tipo !== 'livre';
                const classes = ['talhao'];
                if (item) classes.push('sel');
                if (item && (carreador || item.areaParcial < item.areaFisica - FOLGA)) classes.push('parcial');
                if (apagado) classes.push('apagado');
                const linha = carreador ? 'carreador'
                    : item ? `${ha(item.areaParcial)} ha`
                        : estado.tipo === 'livre' ? `${ha(estado.area)} ha`
                            : estado.tipo === 'sem-cadastro' ? 'sem cadastro' : 'já apontado';
                const botao = criar('button', 'talhao-marcar');
                botao.type = 'button';
                botao.dataset.num = num;
                botao.setAttribute('aria-pressed', String(!!item));
                botao.setAttribute('aria-label', `Talhão ${num}, ${linha}`);
                por(botao, criar('span', 'num', num), criar('span', 'area', linha));
                botao.addEventListener('click', () => {
                    const resultado = apontamento.alternar(num);
                    if (resultado === 'completo') recado(`O talhão ${num} já foi 100% apontado nesta OS.`);
                    if (resultado === 'nao-tem') recado(`A fazenda não tem o talhão ${num} no cadastro do app.`);
                    desenharGrade(num);
                });
                return por(criar('div', classes.join(' ')), botao);
            }));
            const quantos = apontamento.talhoesMarcados().length;
            pronto.textContent = quantos ? `Pronto · ${quantos} ${quantos === 1 ? 'talhão' : 'talhões'} · ${hectares(apontamento.areaTotal())}` : 'Pronto';
            if (foco) {
                const alvo = grade.querySelector(`[data-num="${foco}"]`);
                if (alvo) alvo.focus();
            }
        }

        desenharGrade();
        const janela = abrirJanela({
            titulo: `Talhões da ${numeroDaOS(a)}`,
            conteudo: [criar('p', 'janela-texto', 'Toque para marcar ou desmarcar. A área você muda depois, na lista dos marcados.'),
                grade, por(criar('div', 'rodape-janela'), pronto)],
            aoFechar: () => desenhar('.botao-escolher-talhoes')
        });
        pronto.addEventListener('click', () => janela.fechar());
    }

    // A área feita num talhão
    function editarArea(num) {
        const t = apontamento.marcado(num);
        if (!t) return;
        const naOS = r.daOS.get(num);
        const antes = r.apontado[num] || 0;
        const textos = [naOS !== undefined
            ? `A OS abriu ${hectares(naOS)} deste talhão${antes > FOLGA ? ` e já foram apontados ${hectares(antes)}` : ''}.`
            : `Este talhão não está na OS${antes > FOLGA ? `; já foram apontados ${hectares(antes)} nela` : ''}.`,
            `O talhão tem ${hectares(t.areaFisica)}.`];
        const { entrada, bloco } = campoDeArea('area-talhao', 'Área feita', t.areaParcial);
        const erro = criar('p', 'erro');
        erro.hidden = true;
        const falta = criar('button', 'botao claro', 'O que falta');
        falta.type = 'button';
        const salvar = criar('button', 'botao verde', 'Salvar');
        salvar.type = 'button';
        const tirar = criar('button', 'botao-texto perigo', 'Tirar o talhão');
        tirar.type = 'button';
        entrada.addEventListener('input', () => { erro.hidden = true; });
        const janela = abrirJanela({ titulo: `Talhão ${num}`, conteudo: [criar('p', 'janela-texto', textos.join(' ')), bloco, erro, por(criar('div', 'dois-botoes'), falta, salvar), tirar] });
        entrada.focus();
        entrada.select();
        const fim = () => { janela.fechar(); desenhar(apontamento.marcado(num) ? `.marcado-abrir[data-num="${num}"]` : '#digitar-talhoes'); };
        falta.addEventListener('click', () => { apontamento.oQueFalta(num); fim(); });
        salvar.addEventListener('click', () => {
            const valor = lerNumero(entrada.value);
            if (!(valor > 0)) { erro.textContent = 'Digite uma área maior que zero.'; erro.hidden = false; entrada.focus(); return; }
            if (valor > t.maxArea + FOLGA) { erro.textContent = `Este talhão tem ${hectares(t.maxArea)} para apontar nesta OS. Digite até isso.`; erro.hidden = false; entrada.focus(); return; }
            apontamento.mudarArea(num, valor);
            fim();
        });
        entrada.addEventListener('keydown', evento => { if (evento.key === 'Enter') { evento.preventDefault(); salvar.click(); } });
        tirar.addEventListener('click', () => { apontamento.tirar(num); fim(); });
    }

    // Carreador no rateio: proporcional aos talhões marcados, ou digitado (até o que sobra dele nesta OS)
    function editarCarreador() {
        const rateio = apontamento.carreadorRateado();
        if (!rateio) return;
        const { entrada, bloco } = campoDeArea('area-carreador', 'Área do carreador', rateio.areaParcial);
        const info = criar('p', 'janela-texto', `Proporcional aos talhões marcados: ${hectares(rateio.proporcional)}. O carreador tem ${hectares(rateio.maxArea)} para apontar nesta OS.`);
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
        const fim = () => { janela.fechar(); desenhar(apontamento.carreadorRateado() ? '.marcado-abrir[data-num="6666"]' : '#digitar-talhoes'); };
        proporcional.addEventListener('click', () => { apontamento.ajustarCarreador(null); fim(); });
        salvar.addEventListener('click', () => {
            const valor = lerNumero(entrada.value);
            if (!(valor >= 0)) { erro.textContent = 'Digite a área do carreador.'; erro.hidden = false; entrada.focus(); return; }
            if (valor > rateio.maxArea + FOLGA) { erro.textContent = `O carreador tem ${hectares(rateio.maxArea)} para apontar nesta OS. Digite até isso.`; erro.hidden = false; entrada.focus(); return; }
            apontamento.ajustarCarreador(valor);
            fim();
        });
        entrada.addEventListener('keydown', evento => { if (evento.key === 'Enter') { evento.preventDefault(); salvar.click(); } });
        tirar.addEventListener('click', () => { apontamento.tirar('6666'); fim(); });
    }

    // ---------- Data, equipamentos e insumos ----------

    function editarDatas() {
        janelaDeDatas({
            inicio: r.dataInicio,
            fim: r.dataFim,
            texto: 'Quando a operação foi feita. Se foi num dia só, deixe as duas datas iguais.',
            aoSalvar: (inicio, fim) => { r.dataInicio = inicio; r.dataFim = fim; desenhar(); }
        });
    }

    function blocoEquipamentos() {
        const chips = r.equipamentos.map(e => {
            const tirar = criar('button', 'chip-tirar');
            tirar.type = 'button';
            tirar.setAttribute('aria-label', `Tirar ${e.nome}`);
            tirar.append(icone('fechar', 'p'));
            tirar.addEventListener('click', () => { apontamento.tirarEquipamento(e.nome); desenhar('.botao-mais.equipamentos'); });
            return por(criar('span', 'chip com-tirar'), e.nome, criar('small', '', e.foraDoCadastro ? 'fora do cadastro' : frase(e.propriedade || 'PRÓPRIO')), tirar);
        });
        const mais = criar('button', 'botao-mais equipamentos');
        mais.type = 'button';
        por(mais, icone('mais', 'p'), 'Adicionar');
        mais.addEventListener('click', adicionarEquipamento);
        return por(criar('section', 'bloco-operacao'), criar('h2', 'rotulo', 'Equipamentos'), por(criar('div', 'chips'), ...chips, mais));
    }

    function adicionarEquipamento() {
        const ja = e => r.equipamentos.some(x => x.nome === e.nome);
        abrirEscolha({
            titulo: 'Adicionar equipamento',
            dica: 'Número da frota ou nome',
            itens: texto => buscarEquipamentos(texto),
            rotulo: e => e.nome,
            detalhe: e => `C.C ${e.colB || '-'} · ${frase(e.propriedade || 'PRÓPRIO')}`,
            marcado: ja,
            bloqueado: e => (ja(e) ? 'Esse equipamento já está no apontamento.' : ''),
            focarBusca: true,
            semBusca: 'Digite o número da frota ou o nome do equipamento.',
            vazio: 'Nenhum equipamento com esse número ou nome.',
            aoEscolher: e => { apontamento.adicionarEquipamento(e); desenhar('.botao-mais.equipamentos'); }
        });
    }

    // Insumos: o líder digita o total que usou; a dose é o total dividido pela área (igual ao app de hoje).
    // Na 1059 (pela dose, 29/12): ele digita a dose usada e o total é dose × área, com a nota explicando.
    function blocoInsumos() {
        if (!apontamento.operacaoUsaInsumo()) {
            return por(criar('section', 'bloco-operacao'), criar('h2', 'rotulo', 'Insumos'),
                criar('p', 'vazio-detalhe', 'Esta operação não usa insumo.'));
        }
        const cabeca = por(criar('div', 'bloco-cabeca'), criar('h2', 'rotulo', 'Insumos'), criar('span', 'dica', `usados em ${hectares(apontamento.areaTotal())}`));
        const mais = criar('button', 'botao-mais insumos');
        mais.type = 'button';
        por(mais, icone('mais', 'p'), 'Adicionar insumo');
        mais.addEventListener('click', adicionarInsumo);
        const nota = apontamento.apontaPelaDose()
            ? por(criar('p', 'nota-pre nota-dose'), icone('info', 'p'), 'Nesta operação, digite a dose usada: o total é calculado pela área (dose × área).')
            : null;
        return por(criar('section', 'bloco-operacao'), cabeca, nota, por(criar('div', 'cartao lista-insumos'), ...r.insumos.map(itemDeInsumo), mais));
    }

    function itemDeInsumo(item) {
        const pelaDose = apontamento.apontaPelaDose();
        const entrada = criar('input', 'caixa-dose');
        entrada.id = `${pelaDose ? 'dose' : 'total'}-${item.cod}`;
        entrada.dataset.cod = item.cod;
        entrada.inputMode = 'decimal';
        entrada.autocomplete = 'off';
        entrada.placeholder = '0';
        entrada.value = pelaDose ? item.dose : item.total;
        entrada.setAttribute('aria-label', pelaDose ? `Dose de ${item.desc} (${item.un}/ha)` : `Total usado de ${item.desc} (${item.un})`);
        const contaEl = criar('b', '', '');   // a conta: a dose (pelo total) ou o total (pela dose)
        const faixa = criar('span', 'item-faixa aviso');
        const atualizar = () => {
            contaEl.textContent = pelaDose
                ? `${ha(apontamento.totalDe(item))} ${item.un}`
                : `${numeroDaDose(apontamento.doseDe(item))} ${item.un}/ha`;
            const fora = apontamento.faixaDaDose(item);
            faixa.replaceChildren();
            faixa.hidden = !fora;
            if (fora) por(faixa, icone('alerta', 'p'), `${fora.tipo === 'min' ? 'Abaixo do mínimo' : 'Acima do máximo'} (${String(fora.limite).replace('.', ',')} ${item.un}/ha)`);
        };
        entrada.addEventListener('input', () => {
            if (pelaDose) apontamento.mudarDose(item.cod, entrada.value);
            else apontamento.mudarTotal(item.cod, entrada.value);
            atualizar();
        });
        atualizar();

        const tirar = criar('button', 'botao-icone tirar-insumo');
        tirar.type = 'button';
        tirar.setAttribute('aria-label', `Tirar ${item.desc}`);
        tirar.append(icone('fechar'));
        tirar.addEventListener('click', () => { apontamento.tirarInsumo(item.cod); desenhar('.botao-mais.insumos'); });

        const rotulo = criar('label', 'dose-rotulo', pelaDose ? 'Dose' : 'Total usado');
        rotulo.htmlFor = entrada.id;
        return por(criar('div', 'insumo'),
            por(criar('div', 'insumo-topo'), por(criar('span', 'item-nome'), item.desc, ' ', criar('small', '', item.cod)), tirar),
            por(criar('div', 'insumo-linha'), rotulo, entrada, criar('span', 'dose-un', pelaDose ? `${item.un}/ha` : item.un),
                por(criar('span', 'insumo-total'), pelaDose ? 'Total ' : 'Dose ', contaEl)),
            faixa);
    }

    function adicionarInsumo() {
        const ja = i => r.insumos.some(x => x.cod === String(i.cod));
        abrirEscolha({
            titulo: 'Adicionar insumo',
            dica: 'Código ou nome do insumo',
            itens: texto => buscarInsumos(texto),
            rotulo: i => i.desc,
            detalhe: i => `${i.cod} · ${i.un}`,
            marcado: ja,
            bloqueado: i => (ja(i) ? 'Esse insumo já está no apontamento.' : ''),
            focarBusca: true,
            semBusca: 'Digite o código ou o nome do insumo.',
            vazio: 'Nenhum insumo com esse código ou nome.',
            aoEscolher: i => { apontamento.adicionarInsumo(i); desenhar(`[data-cod="${CSS.escape(String(i.cod))}"]`); }
        });
    }

    // ---------- PEA e observação ----------

    function campoPEA() {
        const entrada = criar('input', 'linha-entrada');
        entrada.id = 'pea';
        entrada.autocomplete = 'off';
        entrada.placeholder = r.peaObrigatorio ? 'Nº da permissão' : 'Nº da permissão (opcional)';   // no 1º, a dica do lado diz que é obrigatório
        entrada.value = r.pea;
        const dica = r.peaObrigatorio ? 'obrigatório'
            : r.origemDoPea === 'apontamento' ? 'do último apontamento'
                : r.origemDoPea === 'abertura' ? 'da abertura' : '';
        const dicaEl = dica ? criar('small', 'linha-dica', dica) : null;
        entrada.addEventListener('input', () => {
            r.pea = entrada.value;
            entrada.closest('label').classList.remove('com-erro');
            if (dicaEl && !r.peaObrigatorio) dicaEl.hidden = true;   // mudou: não é mais o que veio
        });
        return por(criar('label', 'linha-campo'), criar('span', '', 'PEA'), entrada, dicaEl);
    }

    function campoObservacao() {
        const caixa = criar('textarea', 'caixa-entrada');
        caixa.id = 'observacao';
        caixa.rows = 3;
        caixa.maxLength = 1000;
        caixa.placeholder = 'Informações do campo para o controle...';
        caixa.value = r.observacao;
        caixa.addEventListener('input', () => { r.observacao = caixa.value; });
        const rotulo = por(criar('label', 'rotulo-campo'), 'Observação ', criar('span', 'opcional', '(opcional)'));
        rotulo.htmlFor = caixa.id;
        return por(criar('section', 'campo-texto'), rotulo, caixa);
    }

    // ---------- Enviar ----------

    async function enviar() {
        if (enviando) return;
        const sessao = sessaoAtual();
        if (!sessao) return;
        const problema = apontamento.conferir();
        if (problema) { vibrar('erro'); mostrarProblema(problema); return; }

        const encerrar = await perguntarSeTermina();
        if (encerrar === null) return;   // "Voltar e revisar": não envia nada

        const pacote = apontamento.montarPacote({ cracha: sessao.cracha, nome: sessao.nome, encerrar });
        if (!navigator.onLine) { concluir(guardarNaFila(pacote), true); return; }

        enviando = true;
        desenharBotao();
        try {
            const res = await servidor.salvarOS(pacote);
            if (res.success) { concluir(pacote, false, res.codigoTemp || pacote.codigoTemp); return; }
            enviando = false;
            desenharBotao();
            avisarRecusa(res);
        } catch (erro) {
            // A conexão caiu ou o servidor não respondeu: guarda no celular e manda sozinho depois
            // (se ele chegou a gravar, o servidor reconhece o mesmo código e não duplica)
            concluir(guardarNaFila(pacote), true);
        }
    }

    function concluir(pacote, guardada, codigoTemp = pacote.codigoTemp) {
        terminar({ pacote, codigoTemp, guardada });   // o comprovante (o mesmo da abertura), que a Início mostra
        apontamento.descartar();
        if (!guardada) dados.atualizarDepoisDeEnviar(pacote.solicitante_cracha);
        voltarParaAba('#inicio');
    }

    function mostrarProblema(problema) {
        recado(problema.mensagem);
        const seletor = { talhoes: '#digitar-talhoes', equipamentos: '.botao-mais.equipamentos', insumos: '.botao-mais.insumos', pea: '#pea' }[problema.campo];
        const alvo = seletor ? corpo.querySelector(seletor) : null;
        if (!alvo) return;
        if (problema.campo === 'pea') alvo.closest('label').classList.add('com-erro');
        alvo.focus();
    }

    // "A OS termina com este apontamento?": true = encerrar, false = continua aberta, null = voltar sem enviar
    function perguntarSeTermina() {
        return new Promise(resolver => {
            let respondeu = false;
            const conta = apontamento.contaDoEncerramento();
            const linhaDaConta = (rotulo, valor) => por(criar('div'), criar('span', '', rotulo), criar('b', '', valor));
            const nao = criar('button', 'botao verde', 'Não · a OS continua aberta');
            nao.type = 'button';
            const sim = criar('button', 'botao claro perigo-borda', 'Sim · encerrar a OS');
            sim.type = 'button';
            const revisar = criar('button', 'botao-texto', 'Voltar e revisar');
            revisar.type = 'button';
            const janela = abrirJanela({
                titulo: 'A OS termina com este apontamento?',
                conteudo: [
                    criar('p', 'janela-texto', [numeroDaOS(a), a.descricao_fazenda, a.operacao].filter(Boolean).join(' · ')),
                    conta.previsto > 0 ? por(criar('div', 'conta-encerrar'),
                        linhaDaConta('Já apontado', `${ha(conta.ja)} de ${ha(conta.previsto)} ha`),
                        linhaDaConta('Somando este', `${ha(conta.soma)} ha · ${conta.pct}%`)) : null,
                    corrigindo ? criar('p', 'janela-texto', corrigindo.encerrava
                        ? 'Na versão rejeitada, você tinha marcado que a OS terminava com este apontamento.'
                        : 'Na versão rejeitada, a OS continuava aberta depois deste apontamento.') : null,
                    por(criar('div', 'botoes-encerrar'), nao, sim,
                        criar('p', 'nota-encerrar', 'Encerrada, não dá mais para apontar nesta OS.'), revisar)
                ],
                aoFechar: () => { if (!respondeu) resolver(null); }
            });
            const responder = valor => { respondeu = true; janela.fechar(); resolver(valor); };
            nao.addEventListener('click', () => responder(false));
            sim.addEventListener('click', () => responder(true));
            revisar.addEventListener('click', () => responder(null));
        });
    }

    // O servidor não aceitou: mostra o porquê. O apontamento continua na tela para corrigir ou tentar de novo.
    function avisarRecusa(res) {
        vibrar('erro');
        const ok = criar('button', 'botao verde', 'Entendi');
        ok.type = 'button';
        const janela = abrirJanela({
            titulo: res.recusada ? 'O apontamento não foi aceito' : 'Não deu para enviar',
            conteudo: [
                criar('p', 'janela-texto', res.recusada ? 'O servidor não aceitou este apontamento:' : 'O servidor não conseguiu gravar agora. Confira e tente de novo:'),
                criar('p', 'erro', String(res.error || 'Erro sem explicação.')),
                ok
            ]
        });
        ok.addEventListener('click', () => janela.fechar());
    }
}
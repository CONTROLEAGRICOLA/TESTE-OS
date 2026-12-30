// =============================================================
// telas/relatorios.js: a aba PDFs (os PDFs das OS do líder e os relatórios que o controle manda)
// =============================================================
// Parte 6. Começou como o "Meus relatórios" do app de hoje; o Kaique pediu (29/12) que a tela junte
// também os PDFs das OS, porque nem todo líder recebe relatório e a tela ficaria vazia para eles.
//   - PDFs das OS: as OS do líder (abertura, apontamento e encerramento) em que o controle já anexou o PDF
//     (pdf_url na lista de OS que o app já tem). Tocar baixa pelo buscar_pdf, como no detalhe da OS;
//   - relatórios: a lista vem do servidor (meus_relatorios). O que o líder ainda não baixou tem o selo "Novo",
//     guardado no celular na mesma chave do app de hoje (relatorios_vistos_<crachá>). Tocar baixa (buscar_relatorio);
//   - tudo junto, o mais novo primeiro, separado por mês; filtros Todos / Das OS / Relatórios e a busca;
//   - ordem e período (pedido do Kaique, 29/12): o botão "Mais recentes / Mais antigos" na linha do primeiro mês
//     inverte a lista, e o período (o mesmo de Minhas OS, em telas/periodo.js) fica na linha do título.
//     Vale o dia de cada PDF: o da OS ou o do envio do relatório. Os números dos filtros contam só o período;
//   - a aba do menu mostra quantos relatórios são novos (o app.js escuta o aviso "relatorios-novos");
//   - sem internet: mostra o que está guardado; para baixar precisa de internet.
import { criar, por, recado, semAcentos, lerData, animar, rolarDeLado } from '../util.js';
import { icone } from '../icones.js';
import { sessaoAtual } from '../sessao.js';
import * as servidor from '../servidor.js';
import * as dados from '../dados.js';
import { numeroDe, dataDe } from '../regras.js';
import { quandoPuxar } from '../puxar.js';
import { esqueleto } from '../esqueleto.js';
import { salvarPDF } from './acoes-os.js';
import { todoOPeriodo, limitesDoPeriodo, criarBotaoDoPeriodo, desenharBotaoDoPeriodo, escolherPeriodo } from './periodo.js';

// 30/12: os PDFs podem ser muitos (todas as OS lançadas e os relatórios): mostra de 20 em 20, como em Minhas OS.
// Desenhar tudo de uma vez deixava a troca de aba lenta (mais de 3.000 peças na tela).
const DE_CADA_VEZ = 20;
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const FILTROS = [
    { id: 'todos', nome: 'Todos' },
    { id: 'os', nome: 'Das OS' },
    { id: 'relatorios', nome: 'Relatórios' }
];
const TIPO_DO_REGISTRO = { LANCAMENTO: 'Abertura', APONTAMENTO: 'Apontamento', ENCERRAMENTO: 'Encerramento' };

// ---------- Guardado no celular ----------
function lerGuardado(chave, padrao) {
    try {
        const texto = localStorage.getItem(chave);
        return texto ? JSON.parse(texto) : padrao;
    } catch (erro) {
        return padrao;
    }
}

function gravar(chave, valor) {
    try { localStorage.setItem(chave, JSON.stringify(valor)); } catch (erro) { /* sem espaço: só não guarda */ }
}

// Os relatórios que o líder já baixou (a mesma lista do app de hoje)
function vistos(cracha) {
    const lista = lerGuardado('relatorios_vistos_' + cracha, []);
    return Array.isArray(lista) ? lista : [];
}

function marcarVisto(cracha, id) {
    const lista = vistos(cracha);
    if (!lista.includes(id)) gravar('relatorios_vistos_' + cracha, [...lista, id]);
}

// A última lista de relatórios que veio do servidor, para mostrar sem internet: { quando, lista }
function relatoriosGuardados(cracha) {
    const guardada = lerGuardado('relatorios_lista_' + cracha, null);
    return guardada && Array.isArray(guardada.lista) ? guardada : null;
}

// ---------- Textos ----------
// "Relatório do líder - FULANO - 30.10.pdf" → "Relatório de 30/10" (igual ao app de hoje)
export function tituloDoRelatorio(relatorio) {
    const arquivo = String(relatorio.arquivo || '');
    const data = arquivo.match(/(\d{1,2})\.(\d{1,2})\s*\.pdf$/i);
    return data ? `Relatório de ${data[1].padStart(2, '0')}/${data[2].padStart(2, '0')}` : arquivo.replace(/\.pdf$/i, '') || 'Relatório';
}

// "BRUNA FERNANDA SILVA" → "Bruna"
function primeiroNome(nome) {
    const primeiro = String(nome || '').trim().split(/\s+/)[0] || '';
    return primeiro ? primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase() : '';
}

const doisDigitos = n => String(n).padStart(2, '0');
const diaMes = data => `${doisDigitos(data.getDate())}/${doisDigitos(data.getMonth() + 1)}`;
const hora = data => `${doisDigitos(data.getHours())}:${doisDigitos(data.getMinutes())}`;

// "1046-1 APLIC MEC HERB PRE" → "1046 APLIC MEC HERB PRE"
function operacaoCurta(texto) {
    return String(texto || '').trim().replace(/^(\d+)\s*-\s*\d+\s+/, '$1 ').replace(/^(\d+)\s*-\s*/, '$1 ');
}

// ---------- Os itens da tela ----------
// Um relatório da lista do servidor
function itemDoRelatorio(relatorio, novo) {
    const quando = lerData(relatorio.enviado_em);
    const data = quando ? new Date(quando) : null;
    const quem = primeiroNome(relatorio.enviado_por);
    const enviado = data ? `Enviado ${diaMes(data)} às ${hora(data)}` : 'Enviado';
    return {
        tipo: 'relatorio', chave: 'R' + relatorio.id, relatorio, quando, novo,
        titulo: tituloDoRelatorio(relatorio),
        linhas: [quem ? `${enviado} por ${quem}` : enviado],
        busca: semAcentos(`${tituloDoRelatorio(relatorio)} relatorio ${quem}`).toLowerCase()
    };
}

// Uma OS (abertura, apontamento ou encerramento) que já tem PDF
function itemDaOS(registro, mae) {
    const quando = lerData(dataDe(registro));
    const data = quando ? new Date(quando) : null;
    const tipo = TIPO_DO_REGISTRO[registro.tipo_registro] || 'OS';
    const numero = numeroDe(registro, mae) || 'OS sem número';
    const fazenda = String(registro.descricao_fazenda || (mae && mae.descricao_fazenda) || '').trim();
    const operacao = operacaoCurta(registro.operacao || (mae && mae.operacao));
    return {
        tipo: 'os', chave: 'O' + registro.codigoTemp, registro, quando, novo: false,
        titulo: numero, selo: tipo,
        linhas: [fazenda || 'Fazenda não informada', [operacao, data ? diaMes(data) : ''].filter(Boolean).join(' · ')],
        busca: semAcentos(`${numero} ${tipo} ${fazenda} ${operacao} ${registro.fa_codigo || ''}`).toLowerCase()
    };
}

function itensDasOS(cracha) {
    const lista = dados.minhasOS(cracha);
    const porCodigo = new Map(lista.map(r => [r.codigoTemp, r]));
    return lista
        .filter(r => String(r.pdf_url || '').trim())
        .map(r => itemDaOS(r, r.os_origem ? porCodigo.get(r.os_origem) : null));
}

// ---------- O número de relatórios novos (a aba do menu) ----------
function contarNovos(cracha, lista) {
    const ja = new Set(vistos(cracha));
    return lista.filter(r => !ja.has(r.id)).length;
}

function avisarNovos(quantos) {
    window.dispatchEvent(new CustomEvent('relatorios-novos', { detail: quantos }));
}

// Busca a lista de relatórios no servidor e guarda (o app.js chama depois do login e quando chega uma notificação)
export async function atualizarRelatorios() {
    const sessao = sessaoAtual();
    if (!sessao) return null;
    const lista = await servidor.buscarMeusRelatorios(sessao.cracha);
    gravar('relatorios_lista_' + sessao.cracha, { quando: new Date().toISOString(), lista });
    avisarNovos(contarNovos(sessao.cracha, lista));
    return lista;
}

// O número da aba com o que já está guardado (sem ir ao servidor)
export function numeroGuardado() {
    const sessao = sessaoAtual();
    if (!sessao) return 0;
    const guardada = relatoriosGuardados(sessao.cracha);
    return guardada ? contarNovos(sessao.cracha, guardada.lista) : 0;
}

// ---------- A tela ----------
// O filtro, a ordem e o período continuam os mesmos enquanto o app está aberto
let filtroLembrado = 'todos';
let ordemLembrada = 'recentes';   // 'recentes' (o mais novo primeiro) ou 'antigos'
let periodoLembrado = todoOPeriodo();

export function mostrarRelatorios(tela) {
    const sessao = sessaoAtual();
    if (!sessao) return null;
    let ativa = true;
    let buscando = false;
    let filtro = filtroLembrado;
    let ordem = ordemLembrada;
    let periodo = periodoLembrado;
    let semNet = false;
    let quantas = DE_CADA_VEZ;

    const busca = criar('input', 'caixa-entrada');
    busca.type = 'search';
    busca.autocomplete = 'off';
    busca.enterKeyHint = 'search';
    busca.placeholder = 'Buscar OS ou fazenda';
    busca.setAttribute('aria-label', 'Buscar OS ou fazenda');
    const filtros = criar('div', 'filtros');
    filtros.setAttribute('role', 'group');
    filtros.setAttribute('aria-label', 'Mostrar os PDFs');
    const nota = criar('p', 'nota-minhas');
    nota.setAttribute('role', 'status');
    nota.hidden = true;
    const corpo = criar('div', 'corpo-relatorios');
    // O período fica na linha do título, como em Minhas OS (verde quando tem um escolhido)
    const botaoPeriodo = criarBotaoDoPeriodo(abrirPeriodo);
    // A ordem fica na linha do primeiro mês (verde quando está nos mais antigos primeiro)
    const botaoOrdem = criar('button', 'botao-ordem');
    botaoOrdem.type = 'button';
    botaoOrdem.addEventListener('click', () => {
        ordem = ordem === 'antigos' ? 'recentes' : 'antigos';
        ordemLembrada = ordem;
        quantas = DE_CADA_VEZ;
        desenhar();
        animar(corpo, 'anima-lista-aparece');
    });
    tela.replaceChildren(por(criar('section', 'pagina'),
        por(criar('header', 'topo-minhas'),
            por(criar('div', 'linha-titulo'), criar('h1', '', 'PDFs'), botaoPeriodo),
            criar('p', 'subtitulo-relatorios', 'Os PDFs das suas OS e os relatórios do controle. Toque para baixar.'),
            por(criar('label', 'busca-os'), icone('busca'), busca), filtros),
        nota, corpo));
    busca.addEventListener('input', () => { quantas = DE_CADA_VEZ; desenhar(); });
    desenharBotaoDoPeriodo(botaoPeriodo, periodo);
    // Em celular estreito os filtros não cabem: rolam para o lado, como em Minhas OS
    const rolagem = rolarDeLado(filtros);

    const temAlgo = dados.jaTemMinhasOS(sessao.cracha) || relatoriosGuardados(sessao.cracha);
    if (temAlgo) desenhar();
    else corpo.replaceChildren(esqueleto('cartao', 3, 'Buscando os PDFs...'));
    buscar();
    quandoPuxar(tela, buscar);

    async function buscar() {
        if (buscando) return;
        if (!navigator.onLine) { semNet = true; desenhar(); return; }
        buscando = true;
        const [relatorios, os] = await Promise.allSettled([atualizarRelatorios(), dados.atualizarMinhasOS(sessao.cracha)]);
        buscando = false;
        if (!ativa) return;
        semNet = relatorios.status === 'rejected' && os.status === 'rejected';
        desenhar();
    }

    function todosOsItens() {
        const guardada = relatoriosGuardados(sessao.cracha);
        const ja = new Set(vistos(sessao.cracha));
        const relatorios = guardada ? guardada.lista.map(r => itemDoRelatorio(r, !ja.has(r.id))) : [];
        // Na ordem escolhida; o que não tem data fica sempre no fim
        const semData = item => (item.quando ? 0 : 1);
        const pelaData = ordem === 'antigos' ? (a, b) => a.quando - b.quando : (a, b) => b.quando - a.quando;
        return [...relatorios, ...itensDasOS(sessao.cracha)].sort((a, b) => semData(a) - semData(b) || pelaData(a, b));
    }

    function desenhar() {
        const todos = todosOsItens();
        // O período (vale o dia de cada PDF; sem data, só aparece no "Todo o período")
        const limites = limitesDoPeriodo(periodo);
        const doPeriodo = limites ? todos.filter(i => i.quando && i.quando >= limites[0] && i.quando <= limites[1]) : todos;
        const contagem = { todos: doPeriodo.length, os: doPeriodo.filter(i => i.tipo === 'os').length, relatorios: doPeriodo.filter(i => i.tipo === 'relatorio').length };
        // Só mostra os filtros quando tem dos dois tipos (quem não recebe relatório vê só os PDFs das OS)
        const mostrarFiltros = todos.some(i => i.tipo === 'os') && todos.some(i => i.tipo === 'relatorio');
        if (!mostrarFiltros) filtro = 'todos';
        filtros.hidden = !mostrarFiltros;
        filtros.replaceChildren(...FILTROS.map(f => {
            const ativo = f.id === filtro;
            const botao = criar('button', 'filtro' + (ativo ? ' ativo' : ''));
            botao.type = 'button';
            botao.setAttribute('aria-pressed', String(ativo));
            por(botao, f.nome, ' ', criar('small', '', String(contagem[f.id])));
            botao.addEventListener('click', () => { filtro = f.id; filtroLembrado = f.id; quantas = DE_CADA_VEZ; desenhar(); });
            return botao;
        }));
        rolagem.atualizar();

        if (semNet) {
            nota.replaceChildren(icone('semInternet', 'p'), 'Sem internet: estes são os PDFs guardados. Para baixar, precisa de internet.');
            nota.hidden = false;
        } else {
            nota.hidden = true;
        }

        const texto = semAcentos(busca.value.trim()).toLowerCase();
        const mostrar = doPeriodo.filter(i => (filtro === 'todos' || (filtro === 'os' ? i.tipo === 'os' : i.tipo === 'relatorio')) && (!texto || i.busca.includes(texto)));
        if (!todos.length) {
            corpo.replaceChildren(semNet
                ? por(criar('p', 'vazio'), icone('semInternet', 'p'), 'Precisa de internet para ver os PDFs.')
                : por(criar('div', 'cartao vazio-relatorios'),
                    por(criar('span', 'relatorio-icone'), icone('relatorio')),
                    criar('strong', '', 'Nenhum PDF por enquanto'),
                    criar('p', '', 'Quando o controle anexar o PDF de uma OS sua, ou mandar um relatório, ele aparece aqui.')));
            return;
        }
        if (!mostrar.length) {
            const noTodo = periodo.id === 'todos';
            corpo.replaceChildren(vazio(texto
                ? (noTodo ? 'Nada encontrado com essa busca.' : 'Nada encontrado com essa busca nesse período.')
                : (noTodo ? 'Nada aqui por enquanto.' : 'Nada nesse período.'), !noTodo));
            return;
        }
        const focoNaOrdem = document.activeElement === botaoOrdem;
        desenharOrdem();
        const partes = [];
        let mesAtual = '';
        for (const item of mostrar.slice(0, quantas)) {
            const data = item.quando ? new Date(item.quando) : null;
            const mes = data ? `${MESES[data.getMonth()]} de ${data.getFullYear()}` : 'sem data';
            if (mes !== mesAtual) {
                const titulo = criar('h2', 'mes-relatorios', mes.charAt(0).toUpperCase() + mes.slice(1));
                // O botão da ordem vai na linha do primeiro mês (só faz diferença com mais de um PDF)
                partes.push(!partes.length && mostrar.length > 1 ? por(criar('div', 'linha-mes'), titulo, botaoOrdem) : titulo);
                mesAtual = mes;
            }
            partes.push(cartao(item));
        }
        if (mostrar.length > quantas) {
            const mais = criar('button', 'botao claro mostrar-mais');
            mais.type = 'button';
            mais.textContent = `Mostrar mais (${mostrar.length - quantas})`;
            mais.addEventListener('click', () => { quantas += DE_CADA_VEZ; desenhar(); });
            partes.push(mais);
        }
        corpo.replaceChildren(...partes);
        if (focoNaOrdem && botaoOrdem.isConnected) botaoOrdem.focus({ preventScroll: true });
    }

    function vazio(texto, comTodoPeriodo) {
        const caixa = por(criar('div', 'vazio-minhas'), criar('p', 'vazio-detalhe', texto));
        if (comTodoPeriodo) {
            const todos = criar('button', 'botao-texto', 'Ver todo o período');
            todos.type = 'button';
            todos.addEventListener('click', () => mudarPeriodo(todoOPeriodo()));
            caixa.append(todos);
        }
        return caixa;
    }

    // ---------- Ordem e período ----------

    function desenharOrdem() {
        const antigos = ordem === 'antigos';
        botaoOrdem.replaceChildren(icone('ordenar', 'p'), criar('span', '', antigos ? 'Mais antigos' : 'Mais recentes'));
        botaoOrdem.classList.toggle('ativo', antigos);
        botaoOrdem.setAttribute('aria-label', antigos
            ? 'Os mais antigos primeiro. Toque para ver os mais recentes primeiro'
            : 'Os mais recentes primeiro. Toque para ver os mais antigos primeiro');
    }

    function mudarPeriodo(novo) {
        periodo = novo;
        quantas = DE_CADA_VEZ;
        periodoLembrado = novo;
        desenharBotaoDoPeriodo(botaoPeriodo, periodo);
        desenhar();
        animar(corpo, 'anima-lista-aparece');
    }

    function abrirPeriodo() {
        escolherPeriodo({
            periodo,
            explicacao: 'Vale o dia de cada PDF: o da OS (abertura, apontamento ou encerramento) ou o do envio do relatório.',
            aoEscolher: mudarPeriodo
        });
    }

    function cartao(item) {
        const botao = por(criar('button', 'cartao relatorio' + (item.novo ? ' novo' : '')),
            por(criar('span', 'relatorio-icone' + (item.tipo === 'os' ? ' da-os' : '')), icone(item.tipo === 'os' ? 'prancheta' : 'relatorio')),
            por(criar('span', 'textos'),
                por(criar('span', 'relatorio-titulo'), criar('strong', '', item.titulo),
                    item.novo ? criar('span', 'selo verde', 'Novo') : null,
                    item.selo ? criar('span', 'selo cinza', item.selo) : null),
                ...item.linhas.map(l => criar('span', 'linha', l))),
            por(criar('span', 'relatorio-acao'), icone('baixar')));
        botao.type = 'button';
        botao.setAttribute('aria-label', `${item.titulo}${item.selo ? ', ' + item.selo : ''}${item.novo ? ', novo' : ''}. ${item.linhas.join('. ')}. Baixar o PDF`);
        botao.addEventListener('click', () => baixar(item, botao));
        return botao;
    }

    async function baixar(item, botao) {
        if (botao.disabled) return;
        if (!navigator.onLine) { recado('Precisa de internet para baixar o PDF.'); return; }
        botao.disabled = true;
        botao.setAttribute('aria-busy', 'true');
        const acao = botao.querySelector('.relatorio-acao');
        const roda = icone('carregando');
        roda.classList.add('girando');
        acao.replaceChildren(roda);
        try {
            const { nome, base64 } = item.tipo === 'os'
                ? await servidor.buscarPDF(item.registro.codigoTemp)
                : await servidor.buscarRelatorio(item.relatorio.id, sessao.cracha);
            if (!base64) throw new Error('O PDF veio vazio. Tente de novo.');
            salvarPDF(base64, nome);
            recado(item.tipo === 'os' ? 'PDF baixado.' : 'Relatório baixado.');
            if (item.tipo === 'relatorio') {
                marcarVisto(sessao.cracha, item.relatorio.id);
                botao.classList.remove('novo');
                const selo = botao.querySelector('.selo.verde');
                if (selo) selo.remove();
                avisarNovos(numeroGuardado());
            }
        } catch (erro) {
            recado(erro instanceof TypeError || (erro && (erro.name === 'TimeoutError' || erro.name === 'AbortError'))
                ? 'Não consegui falar com o servidor. Confira a internet e tente de novo.'
                : (erro && erro.message) || 'Não consegui baixar o PDF.');
        } finally {
            botao.disabled = false;
            botao.removeAttribute('aria-busy');
            acao.replaceChildren(icone('baixar'));
        }
    }

    return () => { ativa = false; rolagem.parar(); };
}
// =============================================================
// abertura.js: a OS que o líder está abrindo (o rascunho) e as contas dela
// =============================================================
// Sem tela nenhuma: as telas do Abrir OS leem e mudam o rascunho por aqui.
// As regras são as do app de hoje (talhão parcial, rateio do carreador 6666, pré ordem,
// operação que usa insumo, vazão, campos obrigatórios das Configurações) e o pacote que vai
// para o servidor é o mesmo do app de hoje (salvar_os).
import { situacaoDoTalhao, lerTalhoes } from './regras.js';
import { listas } from './dados.js';

let rascunho = null;      // a abertura em andamento (null = nenhuma)
let ordemVendo = null;    // a ordem da programação aberta no "Pré ordem"

export function rascunhoAtual() { return rascunho; }
export function descartarRascunho() { rascunho = null; }

export function verOrdem(ordem) { ordemVendo = ordem; }
export function ordemQueEstaVendo() { return ordemVendo; }

// ---------- Datas ----------

// Hoje em "aaaa-mm-dd" (o formato que vai para o servidor), pela data do celular
export function hojeISO(data = new Date()) {
    const dois = n => String(n).padStart(2, '0');
    return `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}`;
}

// "2026-12-22" → Date (meia-noite daqui, sem virar o dia por causa do fuso)
export function lerISO(texto) {
    const m = String(texto || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

// ---------- Começar ----------

// programacao: 'SIM' ou 'NÃO'. ordem: a ordem da programação (SIM pela lista). pelaLista: veio do "Abrir esta OS"
export function comecar({ programacao, justificativa = '', ordem = null }) {
    const hoje = hojeISO();
    rascunho = {
        programacao,
        justificativa,
        ordem,
        pelaLista: !!ordem,
        areaProgramada: {},     // talhão → área que veio na pré ordem (para avisar se o líder mudar)
        faltou: [],             // o que a pré ordem tinha e o cadastro do app não tem
        fazenda: null,
        talhoes: [],            // os talhões marcados: { num, maxArea, areaParcial, isParcial }
        carreadorAjustado: null, // área do carreador digitada à mão (null = proporcional)
        dataInicio: hoje,
        dataFim: hoje,
        centroCusto: '',        // como está nas listas: "250301-TRATOS CANA PLANTA"
        operacao: '',           // "1046-1 APLIC MEC HERB PRE"
        vazao: '',              // o que o líder digitou (m³/ha)
        equipamentos: [],       // do cadastro do app: { nome, colB, propriedade }
        insumos: [],            // { cod, desc, un, dose } (dose = o que o líder digitou)
        faltouNaOperacao: [],   // operação e equipamentos da pré ordem que o cadastro do app não tem
        observacao: '',
        pea: '',
        preOrdem: null,         // a cópia da pré ordem (como estava), para saber o que o líder mudou
        dataSolicitacao: new Date().toLocaleString('pt-BR')   // a hora em que começou (igual ao app de hoje)
    };
    if (ordem) {
        preencherComOrdem(ordem);
        preencherOperacaoComOrdem(ordem);
        rascunho.preOrdem = copiarPreOrdem(ordem);
    }
    return rascunho;
}

// ---------- Corrigir uma abertura rejeitada (parte 4) ----------
// Volta tudo como foi enviado (a fazenda, os talhões com a área de cada um, o carreador, a operação,
// os equipamentos, os insumos com a dose, o PEA e a observação), para o líder mudar só o que o controle pediu.
// Vai de novo com o mesmo código (editar_rejeitada, igual ao app de hoje). Veio da pré ordem: compara
// com a mesma pré ordem de antes (o analista vê o que mudou).
export function comecarCorrecao(registro) {
    const fora = registro.programacao === 'NÃO';
    comecar({ programacao: fora ? 'NÃO' : 'SIM', justificativa: fora ? String(registro.carreador || '') : '' });
    const r = rascunho;
    r.corrigindo = { codigoTemp: registro.codigoTemp, motivo: String(registro.justificativa_controle || '') };
    r.preOrdem = preOrdemGravada(registro);

    const { fazendas } = listas();
    const fa = String(registro.fa_codigo || '').trim();
    r.fazenda = fa ? fazendas.find(f => String(f.codigo).trim() === fa) || null : null;
    if (fa && !r.fazenda) r.faltou.push(`a fazenda ${fa}`);
    if (r.fazenda) {
        let carreador = null;
        for (const t of lerTalhoes(registro.talhoes)) {
            if (t.num === '6666' && t.rateio) { carreador = t; continue; }
            const cadastro = talhaoDoCadastro(t.num);
            if (!cadastro) { r.faltou.push(`o talhão ${t.num}`); continue; }
            if (r.talhoes.some(x => x.num === t.num)) continue;
            const item = novoTalhao(cadastro);
            if (t.area > 0 && t.area < item.maxArea - 0.001) { item.isParcial = true; item.areaParcial = Math.round(t.area * 100) / 100; }
            r.talhoes.push(item);
        }
        r.talhoes.sort((a, b) => Number(a.num) - Number(b.num));
        // O carreador rateado: volta proporcional; se a área enviada era outra (digitada), volta com ela
        const cadastro6666 = carreador ? talhaoDoCadastro(6666) : null;
        if (cadastro6666 && r.talhoes.length) {
            r.talhoes.push(novoTalhao(cadastro6666));
            const rateio = carreadorRateado();
            if (rateio && Math.abs(rateio.proporcional - carreador.area) > 0.005) r.carreadorAjustado = Math.round(carreador.area * 100) / 100;
        }
    }
    r.dataInicio = lerISO(registro.data_prevista_inicio) ? registro.data_prevista_inicio : r.dataInicio;
    r.dataFim = lerISO(registro.data_prevista_fim) ? registro.data_prevista_fim : r.dataInicio;
    r.centroCusto = String(registro.centro_custo || '');
    r.operacao = String(registro.operacao || '');
    r.vazao = numeroParaMostrar(registro.vazao);
    r.equipamentos = equipamentosGravados(registro.equipamentos);
    r.insumos = (registro.produtos || []).filter(p => p.cod && p.cod !== '-')
        .map(p => ({ cod: String(p.cod), desc: p.desc, un: p.un, dose: numeroParaMostrar(p.dose) }));
    r.pea = String(registro.pea || '');
    r.observacao = String(registro.observacao || '');
    return r;
}

// A pré ordem que ficou gravada na abertura (coluna PRE_ORDEM): { fa, fazenda, operacao, cc, talhoes, insumos, equipamentos } ou null
function preOrdemGravada(registro) {
    try {
        const p = typeof registro.pre_ordem === 'string' ? JSON.parse(registro.pre_ordem || 'null') : registro.pre_ordem;
        const o = p && p.ordem;
        if (!o || !Array.isArray(o.talhoes)) return null;
        return { ...o, insumos: Array.isArray(o.insumos) ? o.insumos : [], equipamentos: Array.isArray(o.equipamentos) ? o.equipamentos : [] };
    } catch (erro) {
        return null;
    }
}

// "1.5" → "1,5" (como aparece no campo); '' quando não é número
function numeroParaMostrar(valor) {
    const n = lerNumero(valor);
    return isNaN(n) ? '' : String(n).replace('.', ',');
}

// "3410 TRATOR MF 7180 [C2], 9999 TRATOR VELHO [X9]" → os equipamentos do cadastro; o que não está
// no cadastro continua (com o C.C que veio entre colchetes), igual ao Apontar
function equipamentosGravados(texto) {
    const { equipamentos } = listas();
    const lista = [];
    for (const parte of String(texto || '').split(',')) {
        const m = parte.trim().match(/^(.*?)\s*(?:\[([^\]]*)\])?$/);
        const nome = m ? m[1].trim() : '';
        if (!nome) continue;
        const cadastro = equipamentos.find(e => e.nome === nome) || equipamentoDoCadastro(nome);
        const item = cadastro || { nome, colB: m[2] ? m[2].trim() : '', propriedade: '', foraDoCadastro: true };
        if (!lista.some(e => e.nome === item.nome)) lista.push(item);
    }
    return lista;
}

// Abriu pela lista: a fazenda e os talhões que ainda estão livres vêm da pré ordem
function preencherComOrdem(ordem) {
    const { fazendas } = listas();
    const fazenda = fazendas.find(f => String(f.codigo).trim() === String(ordem.fa).trim());
    if (!fazenda) { rascunho.faltou.push(`a fazenda ${ordem.fa}`); return; }
    rascunho.fazenda = fazenda;

    for (const t of ordem.talhoes || []) {
        const situacao = situacaoDoTalhao(ordem, t, fazendas);
        if (!situacao.livre) continue;                       // já aberto ou em colheita: fica de fora
        const cadastro = talhaoDoCadastro(t.talhao);
        if (!cadastro) { rascunho.faltou.push(`o talhão ${t.talhao}`); continue; }
        const item = novoTalhao(cadastro);
        // Já abriram uma parte: vem só o que falta. Programado menor que o talhão: vira parcial.
        const aAbrir = situacao.parcial ? situacao.falta : Number(t.area);
        if (aAbrir > 0 && aAbrir < item.maxArea - 0.001) { item.isParcial = true; item.areaParcial = aAbrir; }
        rascunho.talhoes.push(item);
        rascunho.areaProgramada[item.num] = item.areaParcial;   // programado maior que o talhão = o talhão inteiro
    }
}

// ---------- Fazenda ----------

export function escolherFazenda(fazenda) {
    rascunho.fazenda = fazenda;
    rascunho.talhoes = [];
    rascunho.carreadorAjustado = null;
}

export function trocarFazenda() {
    rascunho.fazenda = null;
    rascunho.talhoes = [];
    rascunho.carreadorAjustado = null;
}

// Fazenda própria (código menor que 300000) ou de fornecedor, como no app de hoje
export function tipoDaFazenda(fazenda) {
    if (!fazenda) return '';
    return parseInt(fazenda.codigo, 10) < 300000 ? 'PRÓPRIA' : 'FORNECEDORES';
}

// Busca de fazenda pelo código ou pelo nome (sem ligar para acento)
export function buscarFazendas(texto, limite = 30) {
    const termo = semAcento(texto);
    if (!termo) return [];
    const { fazendas } = listas();
    return fazendas.filter(f => semAcento(`${f.codigo} ${f.nome}`).includes(termo)).slice(0, limite);
}

function semAcento(texto) {
    return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

// ---------- Talhões ----------

const numDe = talhao => String(parseInt(talhao, 10));

function talhaoDoCadastro(num) {
    if (!rascunho || !rascunho.fazenda) return null;
    return (rascunho.fazenda.talhoes || []).find(t => parseInt(t.talhao, 10) === parseInt(num, 10)) || null;
}

function novoTalhao(cadastro) {
    const maxArea = parseFloat(cadastro.area) || 0;
    return { num: numDe(cadastro.talhao), maxArea, areaParcial: maxArea, isParcial: false };
}

// Os talhões da fazenda, em ordem de número
export function talhoesDaFazenda() {
    if (!rascunho || !rascunho.fazenda) return [];
    return (rascunho.fazenda.talhoes || []).slice().sort((a, b) => parseInt(a.talhao, 10) - parseInt(b.talhao, 10));
}

export function estaMarcado(num) {
    return rascunho.talhoes.some(t => t.num === numDe(num));
}

export function marcado(num) {
    return rascunho.talhoes.find(t => t.num === numDe(num)) || null;
}

export function alternarTalhao(num) {
    const chave = numDe(num);
    const i = rascunho.talhoes.findIndex(t => t.num === chave);
    if (i >= 0) { rascunho.talhoes.splice(i, 1); return; }
    const cadastro = talhaoDoCadastro(chave);
    if (cadastro) rascunho.talhoes.push(novoTalhao(cadastro));
    rascunho.talhoes.sort((a, b) => Number(a.num) - Number(b.num));
}

// "1-9, 12, 6666" → marca os que existem na fazenda (os já marcados continuam como estão)
// Devolve os números digitados que a fazenda não tem
export function marcarPorTexto(texto) {
    const naoTem = [];
    for (const n of expandirIntervalos(texto)) {
        if (!talhaoDoCadastro(n)) { naoTem.push(n); continue; }
        if (!estaMarcado(n)) alternarTalhao(n);
    }
    return naoTem;
}

// "1-4, 8" → [1, 2, 3, 4, 8]
export function expandirIntervalos(texto) {
    const resultado = new Set();
    for (const parte of String(texto || '').split(',')) {
        const p = parte.trim();
        if (!p) continue;
        if (p.includes('-')) {
            const [a, b] = p.split('-').map(x => parseInt(x.trim(), 10));
            if (!isNaN(a) && !isNaN(b)) for (let i = Math.min(a, b); i <= Math.max(a, b); i++) resultado.add(i);
        } else {
            const n = parseInt(p, 10);
            if (!isNaN(n)) resultado.add(n);
        }
    }
    return [...resultado];
}

// Área de um talhão (parcial). Igual ou maior que o talhão = o talhão inteiro.
export function mudarArea(num, valor) {
    const t = marcado(num);
    if (!t) return;
    let area = Math.round((parseFloat(String(valor).replace(',', '.')) || 0) * 100) / 100;
    if (area <= 0 || area >= t.maxArea - 0.001) { t.areaParcial = t.maxArea; t.isParcial = false; return; }
    t.areaParcial = area;
    t.isParcial = true;
}

// ---------- Carreador (talhão 6666) ----------
// Marcado junto com outros talhões, o carreador entra rateado: a parte dele proporcional à área marcada.

export function modoRateio() {
    return estaMarcado(6666) && rascunho.talhoes.some(t => t.num !== '6666');
}

export function carreadorRateado() {
    if (!modoRateio()) return null;
    let areaDaFazendaSem6666 = 0;
    let area6666 = 0;
    for (const t of rascunho.fazenda.talhoes || []) {
        const area = parseFloat(t.area) || 0;
        if (parseInt(t.talhao, 10) === 6666) area6666 = area; else areaDaFazendaSem6666 += area;
    }
    const marcada = rascunho.talhoes.filter(t => t.num !== '6666').reduce((s, t) => s + t.areaParcial, 0);
    const proporcional = areaDaFazendaSem6666 > 0 ? Math.min(area6666 * marcada / areaDaFazendaSem6666, area6666) : 0;
    const ajustada = rascunho.carreadorAjustado !== null;
    return {
        num: '6666 (Rateio)',
        maxArea: area6666,
        proporcional,
        areaParcial: ajustada ? Math.min(rascunho.carreadorAjustado, area6666) : proporcional,
        isParcial: ajustada
    };
}

// Carreador: digitar a área (null volta ao proporcional)
export function ajustarCarreador(valor) {
    if (valor === null) { rascunho.carreadorAjustado = null; return; }
    const area = Math.max(0, Math.round((parseFloat(String(valor).replace(',', '.')) || 0) * 100) / 100);
    rascunho.carreadorAjustado = area;
}

// Os talhões como vão para a OS: os marcados e, no rateio, o carreador no lugar do 6666
export function talhoesDaOS() {
    if (!rascunho) return [];
    const rateio = carreadorRateado();
    const comuns = rascunho.talhoes.filter(t => !(rateio && t.num === '6666'));
    return rateio ? [...comuns, rateio] : comuns.slice();
}

export function areaTotal() {
    return Math.round(talhoesDaOS().reduce((s, t) => s + t.areaParcial, 0) * 100) / 100;
}

// A área como vai para o servidor ("7.69"): a soma com duas casas, igual ao app de hoje
export function areaTotalTexto() {
    return talhoesDaOS().reduce((s, t) => s + t.areaParcial, 0).toFixed(2);
}

// ---------- Comparação com a pré ordem (só os talhões, nesta parte) ----------
// Talhão que ficou de fora não é mudança: fica para depois (igual ao app de hoje).
export function comparacaoDosTalhoes() {
    if (!rascunho || !rascunho.pelaLista) return null;
    const programado = rascunho.areaProgramada;
    const mudancas = [];
    for (const t of talhoesDaOS()) {
        const num = t.num.includes('Rateio') ? '6666' : t.num;
        const rateioAutomatico = t.num.includes('Rateio') && !t.isParcial;
        if (programado[num] === undefined) mudancas.push({ tipo: 'a mais', num, depois: t.areaParcial });
        else if (!rateioAutomatico && Math.abs(programado[num] - t.areaParcial) > 0.0051) {
            mudancas.push({ tipo: 'área', num, antes: programado[num], depois: t.areaParcial });
        }
    }
    const marcados = talhoesDaOS().map(t => (t.num.includes('Rateio') ? '6666' : t.num));
    const paraDepois = Object.keys(programado).filter(num => !marcados.includes(num));
    return { mudancas, paraDepois, areaParaDepois: paraDepois.reduce((s, num) => s + programado[num], 0) };
}

// =============================================================
// Parte 2b: operação, equipamentos, insumos, conferência e o pacote
// =============================================================

const ordenarTexto = (a, b) => String(a).localeCompare(String(b), 'pt-BR', { numeric: true, sensitivity: 'base' });
const codigoDe = texto => (String(texto || '').trim().match(/^\d+/) || [String(texto || '').trim()])[0];   // "1046-1 APLIC..." → "1046"

// "1,5" ou "1.5" → 1.5 (NaN quando não é número)
export function lerNumero(texto) {
    const t = String(texto === undefined || texto === null ? '' : texto).trim();
    if (!t) return NaN;
    return parseFloat(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
}

// ---------- Pré ordem: operação, insumos e equipamentos ----------

// O equipamento no cadastro do app: pelo nome igual; se não, pelo número da frota (se só um tiver esse número)
export function equipamentoDoCadastro(nome) {
    const { equipamentos } = listas();
    const limpo = t => String(t || '').trim().toUpperCase().replace(/\s+/g, ' ');
    const frotaDe = t => (String(t || '').match(/^\s*(\d+)/) || [])[1] || '';
    const exato = equipamentos.find(e => limpo(e.nome) === limpo(nome));
    if (exato) return exato;
    const frota = frotaDe(nome);
    const mesmos = frota ? equipamentos.filter(e => frotaDe(e.nome) === frota) : [];
    return mesmos.length === 1 ? mesmos[0] : null;
}

// A operação da programação ("1046" no centro de custo "250301") como está nas listas do app
function operacaoDaOrdem(ordem) {
    return listas().operacoes.find(r => String(r.operacao).startsWith(ordem.operacao + '-')
        && String(r.centroCusto).startsWith(ordem.centroCusto + '-')) || null;
}

// Abriu pela lista: centro de custo, operação, insumos (com a dose programada) e equipamentos
function preencherOperacaoComOrdem(ordem) {
    const reg = operacaoDaOrdem(ordem);
    if (reg) {
        rascunho.centroCusto = reg.centroCusto;
        rascunho.operacao = reg.operacao;
    } else {
        rascunho.faltouNaOperacao.push(`a operação ${ordem.operacao}`);
    }
    const { insumos } = listas();
    for (const x of ordem.insumos || []) {
        if (rascunho.insumos.some(i => i.cod === String(x.cod))) continue;
        const ref = insumos.find(i => String(i.cod) === String(x.cod));
        rascunho.insumos.push({
            cod: String(x.cod),
            desc: ref ? ref.desc : x.insumo,
            un: ref ? ref.un : String(x.unidade || '').replace(/\/ha$/i, ''),
            dose: x.dose === undefined || x.dose === null ? '' : String(x.dose)
        });
    }
    for (const e of ordem.equipamentos || []) {
        const cad = equipamentoDoCadastro(e.nome);
        if (!cad) { rascunho.faltouNaOperacao.push(`o equipamento ${e.nome}`); continue; }
        if (!rascunho.equipamentos.some(x => x.nome === cad.nome)) rascunho.equipamentos.push(cad);
    }
}

// A cópia da pré ordem na hora do "Abrir esta OS", já com o que falta abrir (igual ao copiarPreOrdem do app de hoje)
function copiarPreOrdem(o) {
    const { fazendas, insumos } = listas();
    const reg = operacaoDaOrdem(o);
    return {
        fa: String(o.fa).trim(), fazenda: o.fazenda,
        operacao: reg ? reg.operacao : `${o.operacao}-${o.descricao}`,
        cc: reg ? reg.centroCusto : String(o.centroCusto),
        talhoes: (o.talhoes || []).filter(t => situacaoDoTalhao(o, t, fazendas).livre).map(t => {
            const num = numDe(t.talhao);
            return { num, area: Math.round((rascunho.areaProgramada[num] ?? situacaoDoTalhao(o, t, fazendas).falta) * 100) / 100 };
        }),
        insumos: operacaoUsaInsumo() ? (o.insumos || []).map(x => {
            const ref = insumos.find(i => String(i.cod) === String(x.cod));
            return { cod: String(x.cod), desc: ref ? ref.desc : x.insumo, un: ref ? ref.un : String(x.unidade || '').replace(/\/ha$/i, ''), dose: Number(x.dose) || 0 };
        }) : [],
        equipamentos: [...new Set((o.equipamentos || []).map(e => (equipamentoDoCadastro(e.nome) || e).nome))]
    };
}

// ---------- Centro de custo e operação ----------

export function centrosDeCusto() {
    return [...new Set(listas().operacoes.map(o => o.centroCusto))].filter(Boolean).sort(ordenarTexto);
}

export function operacoesDoCentro(cc) {
    return [...new Set(listas().operacoes.filter(o => o.centroCusto === cc).map(o => o.operacao))].filter(Boolean).sort(ordenarTexto);
}

// Trocou o centro de custo: a operação fica se ela também existe no novo; se não, sai
export function escolherCentroCusto(cc) {
    rascunho.centroCusto = cc;
    if (rascunho.operacao && !operacoesDoCentro(cc).includes(rascunho.operacao)) escolherOperacao('');
}

// Trocou a operação: se a nova não pede vazão, o que foi digitado sai (igual ao app de hoje)
export function escolherOperacao(op) {
    rascunho.operacao = op;
    if (!operacaoPedeVazao()) rascunho.vazao = '';
}

// A operação usa insumo? Só não usa quando a ORIGEM dela é PRODUCAO. Sem operação escolhida: usa.
export function operacaoUsaInsumo() {
    if (!rascunho) return true;
    const reg = listas().operacoes.find(o => o.centroCusto === rascunho.centroCusto && o.operacao === rascunho.operacao);
    const origem = String((reg && reg.origem) || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
    return origem !== 'PRODUCAO';
}

// A operação pede vazão? (as operações marcadas nas Configurações do portal: "1046-1 APLIC..." → "1046")
export function operacaoPedeVazao() {
    const codigo = (String(rascunho && rascunho.operacao || '').trim().match(/^(\d+)/) || [])[1];
    return !!codigo && listas().regras.vazao.includes(codigo);
}

// A vazão como vai para o servidor: número, ou '' (vazia)
export function vazaoParaEnviar() {
    if (!String(rascunho.vazao || '').trim()) return '';
    const n = lerNumero(rascunho.vazao);
    return isNaN(n) ? '' : n;
}

// ---------- Equipamentos ----------

export function buscarEquipamentos(texto, limite = 60) {
    const termo = semAcento(texto);
    if (!termo) return [];
    return listas().equipamentos.filter(e => semAcento(`${e.nome} ${e.colB || ''}`).includes(termo)).slice(0, limite);
}

export function adicionarEquipamento(e) {
    if (rascunho.equipamentos.some(x => x.nome === e.nome)) return false;
    rascunho.equipamentos.push(e);
    return true;
}

export function tirarEquipamento(nome) {
    rascunho.equipamentos = rascunho.equipamentos.filter(e => e.nome !== nome);
}

// ---------- Insumos ----------

export function buscarInsumos(texto, limite = 60) {
    const termo = semAcento(texto);
    if (!termo) return [];
    return listas().insumos.filter(i => semAcento(i.full || `${i.cod} - ${i.desc}`).includes(termo)).slice(0, limite);
}

// Põe o insumo na OS (sem dose). false = ele já estava
export function adicionarInsumo(ref) {
    if (rascunho.insumos.some(i => i.cod === String(ref.cod))) return false;
    rascunho.insumos.push({ cod: String(ref.cod), desc: ref.desc, un: ref.un, dose: '' });
    return true;
}

export function tirarInsumo(cod) {
    rascunho.insumos = rascunho.insumos.filter(i => i.cod !== String(cod));
}

export function mudarDose(cod, texto) {
    const item = rascunho.insumos.find(i => i.cod === String(cod));
    if (item) item.dose = String(texto);
}

// Dose (número; 0 quando vazia) e total (dose × área da OS, duas casas, igual ao app de hoje)
export function doseDe(item) {
    const n = lerNumero(item.dose);
    return isNaN(n) ? 0 : n;
}

export function totalDe(item) {
    return (doseDe(item) * (parseFloat(areaTotalTexto()) || 0)).toFixed(2);
}

// A dose está fora da faixa do cadastro? { tipo: 'min' | 'max', limite } ou null
export function faixaDaDose(item) {
    const ref = listas().insumos.find(i => String(i.cod) === String(item.cod));
    const dose = doseDe(item);
    if (!ref || !(dose > 0)) return null;
    const min = parseFloat(ref.min) || 0;
    const max = parseFloat(ref.max) || 0;
    if (min > 0 && dose < min) return { tipo: 'min', limite: min };
    if (max > 0 && dose > max) return { tipo: 'max', limite: max };
    return null;
}

// ---------- O que mudou da pré ordem (igual ao compararComPreOrdem do app de hoje) ----------
// { mudancas: [{ tipo, item, antes, depois, dif }], depois: { talhoes, area } | null, iguais } ou null.
// Esses textos vão para o servidor (o analista vê no portal), por isso são os mesmos do app de hoje.
export function comparacaoComPreOrdem() {
    const preOrdem = rascunho && rascunho.preOrdem;
    if (!preOrdem) return null;
    const mudancas = [], iguais = [];
    const mudou = (tipo, item, antes, depois, dif = '') => mudancas.push({ tipo, item, antes, depois, dif });
    const ha = n => (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const dose = (n, un) => n > 0 ? `${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 3 })} ${un}/ha` : 'sem dose';

    // Fazenda, centro de custo e operação
    const fazenda = rascunho.fazenda;
    const faAgora = fazenda ? String(fazenda.codigo).trim() : '';
    const mesmaFazenda = faAgora === preOrdem.fa;
    if (!mesmaFazenda) mudou('Fazenda', '', `${preOrdem.fa} ${preOrdem.fazenda}`, fazenda ? `${faAgora} ${fazenda.nome}` : 'em branco');
    const op = rascunho.operacao, cc = rascunho.centroCusto;
    if (codigoDe(op) !== codigoDe(preOrdem.operacao)) mudou('Operação', '', preOrdem.operacao, op || 'em branco'); else iguais.push('operação');
    if (codigoDe(cc) !== codigoDe(preOrdem.cc)) mudou('Centro de custo', '', preOrdem.cc, cc || 'em branco'); else iguais.push('centro de custo');

    // Talhões: área diferente ou talhão que não estava = mudança; o que não entrou fica para depois
    let depois = null;
    if (mesmaFazenda) {
        const agora = talhoesDaOS().map(t => ({ num: t.num.includes('Rateio') ? '6666' : t.num, area: t.areaParcial, rateio: t.num.includes('Rateio') && !t.isParcial }));
        const certos = [];
        agora.forEach(t => {
            const antes = preOrdem.talhoes.find(x => x.num === t.num);
            const nome = `Talhão ${t.num}${t.num === '6666' ? ' (carreador)' : ''}`;
            if (!antes) mudou('Talhão a mais', nome, 'não tinha', `${ha(t.area)} ha`);
            else if (!t.rateio && Math.abs(antes.area - t.area) > 0.0051) mudou('Área', nome, `${ha(antes.area)} ha`, `${ha(t.area)} ha`, `${t.area > antes.area ? '↑' : '↓'} ${ha(Math.abs(t.area - antes.area))} ha`);
            else certos.push(t.num);
        });
        if (certos.length) iguais.push(`${certos.length > 1 ? 'talhões' : 'talhão'} ${certos.join(', ')}`);
        const fora = preOrdem.talhoes.filter(x => !agora.some(t => t.num === x.num));
        if (fora.length) depois = { talhoes: fora.map(x => x.num), area: Math.round(fora.reduce((s, x) => s + x.area, 0) * 100) / 100 };
    }

    // Insumos e doses
    const insumosAgora = !operacaoUsaInsumo() ? [] : rascunho.insumos.map(x => ({ cod: x.cod, desc: x.desc, un: x.un, dose: doseDe(x) }));
    let insumosIguais = 0;
    preOrdem.insumos.forEach(antes => {
        const i = insumosAgora.findIndex(x => x.cod === antes.cod && !x.visto);
        const nome = `${antes.cod} ${antes.desc}`;
        if (i < 0) { mudou('Insumo', nome, dose(antes.dose, antes.un), 'tirou'); return; }
        insumosAgora[i].visto = true;
        const d = insumosAgora[i].dose;
        if (Math.abs(d - antes.dose) < 0.0005) { insumosIguais++; return; }
        const pct = antes.dose > 0 && d > 0 ? Math.round(Math.abs(d / antes.dose - 1) * 100) : 0;
        mudou('Dose', nome, dose(antes.dose, antes.un), dose(d, insumosAgora[i].un), pct ? `${d > antes.dose ? '↑' : '↓'} ${pct}%` : '');
    });
    insumosAgora.filter(x => !x.visto).forEach(x => mudou('Insumo', `${x.cod} ${x.desc}`, 'não tinha', dose(x.dose, x.un)));
    if (insumosIguais) iguais.push(`${insumosIguais} ${insumosIguais > 1 ? 'insumos' : 'insumo'}`);

    // Equipamentos (pré ordem sem equipamento: escolher um não é mudança, é preencher o que faltava)
    const eqAgora = rascunho.equipamentos.map(e => e.nome);
    preOrdem.equipamentos.filter(n => !eqAgora.includes(n)).forEach(n => mudou('Equipamento', n, 'estava', 'tirou'));
    if (preOrdem.equipamentos.length) eqAgora.filter(n => !preOrdem.equipamentos.includes(n)).forEach(n => mudou('Equipamento', n, 'não tinha', 'colocou'));
    const eqIguais = preOrdem.equipamentos.filter(n => eqAgora.includes(n)).length;
    if (eqIguais) iguais.push(`${eqIguais} ${eqIguais > 1 ? 'equipamentos' : 'equipamento'}`);

    return { mudancas, depois, iguais: iguais.join(', ') };
}

// ---------- Conferência (o que falta antes de seguir) ----------
// ate: 'onde', 'operacao' ou 'enviar' (confere os passos até ele).
// Devolve o primeiro problema { passo, campo, mensagem } ou null. As regras são as das Configurações do portal.
export function conferir(ate = 'enviar', { ccsComLista = null } = {}) {
    const exige = listas().regras.obrigatorios;
    const r = rascunho;
    const problema = (passo, campo, mensagem) => ({ passo, campo, mensagem });

    // Onde
    if (!r.fazenda && exige.fazenda) return problema('onde', 'fazenda', 'Escolha a fazenda.');
    if (!talhoesDaOS().length && exige.talhoes) return problema('onde', 'talhoes', r.fazenda ? 'Marque pelo menos um talhão.' : 'Escolha a fazenda e marque os talhões.');
    if (!r.dataInicio && exige.data) return problema('onde', 'data', 'Escolha a data de execução.');
    if (ate === 'onde') return null;

    // Operação
    if (!r.centroCusto && exige.centro_custo) return problema('operacao', 'centro_custo', 'Escolha o centro de custo.');
    if (!r.operacao && exige.operacao) return problema('operacao', 'operacao', r.centroCusto ? 'Escolha a operação.' : 'Escolha o centro de custo e a operação.');
    // Centro de custo que usa a lista: OS programada sai da lista ("Abrir esta OS"). Aberta à mão é quebra de programação.
    // (Corrigindo uma rejeitada não confere: ela já saiu da lista quando foi aberta.)
    if (r.programacao === 'SIM' && !r.pelaLista && !r.corrigindo && Array.isArray(ccsComLista) && ccsComLista.map(String).includes(codigoDe(r.centroCusto))) {
        return problema('operacao', 'lista', `O centro de custo ${codigoDe(r.centroCusto)} usa a lista da programação. `
            + 'Se a OS está programada, volte e escolha a ordem na lista. Se ela não está na lista, comece de novo pelo Abrir OS, responda "Não" e escreva a justificativa.');
    }
    const textoVazao = String(r.vazao || '').trim();
    if (operacaoPedeVazao() && !textoVazao) return problema('operacao', 'vazao', 'Esta operação pede a vazão. Digite a vazão (m³/ha).');
    if (textoVazao && !(lerNumero(textoVazao) > 0)) return problema('operacao', 'vazao', 'A vazão precisa ser um número maior que zero (m³/ha), ou ficar vazia.');
    if (!r.equipamentos.length && exige.equipamentos) return problema('operacao', 'equipamentos', 'Adicione pelo menos um equipamento.');
    const usaInsumo = operacaoUsaInsumo();
    // Sem operação (quando ela é opcional) não dá para saber se usa insumo, então não cobra
    if (usaInsumo && !r.insumos.length && exige.insumos && r.operacao) return problema('operacao', 'insumos', 'Adicione pelo menos um insumo.');
    if (usaInsumo && exige.dose) {
        const semDose = r.insumos.find(x => !(doseDe(x) > 0));
        if (semDose) return problema('operacao', 'dose:' + semDose.cod, `Digite a dose do insumo ${semDose.cod} - ${semDose.desc}.`);
    }
    if (ate === 'operacao') return null;

    // Enviar
    if (r.programacao === 'NÃO' && exige.justificativa && !String(r.justificativa || '').trim()) return problema('enviar', 'justificativa', 'OS fora da programação precisa da justificativa.');
    if (exige.pea && !String(r.pea || '').trim()) return problema('enviar', 'pea', 'Digite o número do PEA. Ele é obrigatório na abertura de OS.');
    if (exige.observacao && !String(r.observacao || '').trim()) return problema('enviar', 'observacao', 'Escreva a observação. Ela é obrigatória na abertura de OS.');
    return null;
}

// ---------- O pacote (o mesmo "salvar_os" do app de hoje) ----------

// "23122026-074912": o código provisório da OS (dia, mês, ano, hora), igual ao app de hoje
export function codigoProvisorio(agora = new Date()) {
    const dois = n => String(n).padStart(2, '0');
    return `${dois(agora.getDate())}${dois(agora.getMonth() + 1)}${agora.getFullYear()}-${dois(agora.getHours())}${dois(agora.getMinutes())}${dois(agora.getSeconds())}`;
}

export function montarPacote({ cracha, nome }) {
    const r = rascunho;
    const usaInsumo = operacaoUsaInsumo();
    const doseTexto = x => { const n = lerNumero(x.dose); return isNaN(n) ? '' : String(n); };
    const pacote = {
        action: r.corrigindo ? 'editar_rejeitada' : 'salvar_os',              // corrigindo: troca a versão rejeitada
        codigoTemp: r.corrigindo ? r.corrigindo.codigoTemp : codigoProvisorio(),   // (com o mesmo código, como hoje)
        codigoOS: '',
        status_aprovacao: 'Em análise',
        tipo_registro: 'LANCAMENTO',
        os_origem: '',
        programacao: r.programacao,
        carreador: r.programacao === 'NÃO' ? r.justificativa : '',   // a justificativa vai na coluna CARREADOR (como hoje)
        data_solicitacao: r.dataSolicitacao,
        solicitante_cracha: cracha,
        solicitante_nome: nome,
        tipo_fazenda: tipoDaFazenda(r.fazenda),
        fa_codigo: r.fazenda ? r.fazenda.codigo : '',
        descricao_fazenda: r.fazenda ? r.fazenda.nome : '',
        centro_custo: r.centroCusto,
        operacao: r.operacao,
        data_prevista_inicio: r.dataInicio || '',
        data_prevista_fim: r.dataFim || r.dataInicio || '',
        observacao: String(r.observacao || '').trim(),
        pea: String(r.pea || '').trim(),
        area_total: areaTotalTexto(),
        talhoes: talhoesDaOS().map(t => `${t.num}:${t.areaParcial.toFixed(2)}ha`).join(', '),
        frota: r.equipamentos.map(e => e.colB ? `${e.nome} [${e.colB}]` : e.nome).join(', '),
        produtos: usaInsumo ? r.insumos.map(x => ({ cod: x.cod, desc: x.desc, un: x.un, dose: doseTexto(x), total: totalDe(x) })) : [],
        vazao: vazaoParaEnviar()   // m³/ha; '' = sem vazão
    };
    // Veio da pré ordem: vai junto como ela estava e o que o líder mudou (o analista vê no portal)
    const comparacao = comparacaoComPreOrdem();
    if (comparacao) pacote.pre_ordem = { ordem: r.preOrdem, ...comparacao };
    return pacote;
}

// ---------- Depois de enviar ----------
// O comprovante fica guardado aqui até a Início mostrar (uma vez só)
let comprovante = null;

export function terminar({ pacote, codigoTemp, guardada }) {
    comprovante = { pacote, codigoTemp, guardada };
    rascunho = null;
}

export function pegarComprovante() {
    const c = comprovante;
    comprovante = null;
    return c;
}
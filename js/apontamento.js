// =============================================================
// apontamento.js: o apontamento que o líder está fazendo (o rascunho) e as contas dele
// =============================================================
// Sem tela nenhuma: a tela Apontar lê e muda o rascunho por aqui.
// As regras são as do app de hoje: o talhão todo apontado sai da lista, o carreador (6666) entra
// rateado, o PEA é obrigatório no 1º apontamento da OS, o insumo vai pelo total usado (a dose sai
// da conta) e o pacote é o mesmo "salvar_os" (APONTAMENTO ou ENCERRAMENTO, com a OS de origem).
// Decidido com o Kaique (23/12):
//   - os talhões da OS que ainda faltam já vêm marcados (ele tira o que não fez);
//   - o talhão aberto só em parte na OS vem com a área aberta na OS, não com o talhão inteiro
//     (se fez mais, ele aumenta, até o que sobra do talhão);
//   - o total do insumo vem o da abertura, como hoje.
// Na 1059 (29/12, igual ao app de hoje desde 28/12) é ao contrário: o líder digita a DOSE usada (vem a da
// abertura) e o total sai da conta (dose × área). Ver "Apontamento pela dose" mais abaixo.
// O que já foi apontado conta o lançado, o que está em análise e o que está na fila do celular
// (rejeitado e cancelado não contam). O app de hoje não contava a fila.
import { listas } from './dados.js';
import { lerData } from './util.js';
import { dataDe, lerTalhoes, REJEITADA, CANCELADA_LIDER, CANCELADA_CONTROLE } from './regras.js';
import { hojeISO, lerNumero, codigoProvisorio, expandirIntervalos, equipamentoDoCadastro } from './abertura.js';

const FOLGA = 0.001;   // abaixo disso, a área é zero (conta de número quebrado)
const arred = n => Math.round(n * 100) / 100;
const numDe = talhao => String(parseInt(talhao, 10));
const cancelada = r => r.status_aprovacao === CANCELADA_LIDER || r.status_aprovacao === CANCELADA_CONTROLE;

let rascunho = null;   // o apontamento em andamento (null = nenhum)

export function rascunhoAtual() { return rascunho; }
export function descartar() { rascunho = null; }

// ---------- Ler o que veio do servidor ----------

// A leitura dos talhões ("12:5.59ha, 6666 (Rateio):1.04ha") mudou para o regras.js (a parte 4 também usa)
export { lerTalhoes };

// Os apontamentos desta OS que valem. lista = as OS do líder (a fila do celular + o servidor).
export function apontamentosDaOS(lista, codigoDaAbertura) {
    return lista.filter(r => r.tipo_registro !== 'LANCAMENTO'
        && String(r.os_origem || '') === String(codigoDaAbertura)
        && r.status_aprovacao !== REJEITADA && !cancelada(r));
}

// Quanto já foi apontado em cada talhão: { '12': 3.2, '6666': 0.4 }
function apontadoPorTalhao(anteriores) {
    const soma = {};
    for (const ap of anteriores) for (const t of lerTalhoes(ap.talhoes)) soma[t.num] = (soma[t.num] || 0) + t.area;
    return soma;
}

// O PEA que já vem preenchido: o do último apontamento que tem PEA; se nenhum tem, o da abertura
function peaSugerido(abertura, anteriores) {
    const comPEA = anteriores.filter(o => String(o.pea || '').trim()).sort((a, b) => lerData(dataDe(b)) - lerData(dataDe(a)));
    if (comPEA.length) return { pea: String(comPEA[0].pea).trim(), origem: 'apontamento' };
    const daAbertura = String(abertura.pea || '').trim();
    return { pea: daAbertura, origem: daAbertura ? 'abertura' : '' };
}

// "3410 TRATOR JD [250201], 2207 GRADE" → os equipamentos, como estão no cadastro do app.
// O que não está no cadastro continua (igual ao app de hoje), com o C.C que veio entre colchetes.
function equipamentosDaOS(texto) {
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

// ---------- Começar ----------

// abertura: a OS (a linha da abertura que veio do servidor). lista: as OS do líder (fila + servidor).
export function comecar({ abertura, lista }) {
    const { fazendas } = listas();
    const fazenda = fazendas.find(f => String(f.codigo).trim() === String(abertura.fa_codigo).trim()) || null;
    const anteriores = apontamentosDaOS(lista, abertura.codigoTemp);
    const daOS = new Map();   // talhão → área aberta na OS (o carreador rateado fica à parte)
    let tinhaCarreador = false;
    for (const t of lerTalhoes(abertura.talhoes)) {
        if (t.num === '6666' && t.rateio) { tinhaCarreador = true; continue; }
        daOS.set(t.num, arred((daOS.get(t.num) || 0) + t.area));
    }
    const { pea, origem } = peaSugerido(abertura, anteriores);
    const hoje = hojeISO();
    rascunho = {
        abertura,
        fazenda,
        anteriores,
        apontado: apontadoPorTalhao(anteriores),
        daOS,
        tinhaCarreador,
        faltou: [],             // talhões da OS que o cadastro do app não tem
        talhoes: [],            // { num, areaFisica, maxArea, padrao, areaParcial, foraDaOS, alemDaOS }
        carreadorAjustado: null,
        dataInicio: hoje,
        dataFim: hoje,
        equipamentos: equipamentosDaOS(abertura.equipamentos),
        insumos: (abertura.produtos || []).filter(p => p.cod && p.cod !== '-').map(p => ({
            cod: String(p.cod), desc: p.desc, un: p.un, total: numeroParaMostrar(p.total), dose: numeroParaMostrar(p.dose)
        })),
        pea,
        origemDoPea: origem,
        peaObrigatorio: anteriores.length === 0,   // nenhum apontamento antes: este é o 1º
        observacao: '',
        dataSolicitacao: new Date().toLocaleString('pt-BR')   // a hora em que começou (igual ao app de hoje)
    };
    if (fazenda) {
        for (const num of [...daOS.keys()].sort((a, b) => Number(a) - Number(b))) {
            const item = novoItem(num);
            if (!item) { rascunho.faltou.push(num); continue; }
            if (item.padrao <= FOLGA) continue;   // já foi todo apontado nesta OS: fica fora da lista
            rascunho.talhoes.push(item);
        }
        // A OS tinha o carreador: ele vem junto, rateado pelos talhões marcados (se ainda sobra carreador)
        const carreador = tinhaCarreador ? novoItem('6666') : null;
        if (carreador && carreador.maxArea > FOLGA && rascunho.talhoes.length) rascunho.talhoes.push(carreador);
    }
    return rascunho;
}

// ---------- Corrigir um apontamento rejeitado (parte 4) ----------
// registro: o apontamento (ou encerramento) rejeitado. abertura: a OS dele. lista: as OS do líder.
// Volta como foi enviado: os talhões com a área de cada um, o carreador, a data, os equipamentos,
// os insumos (o total usado), o PEA e a observação. Vai de novo com o mesmo código (editar_rejeitada).
// O que já foi apontado não conta o rejeitado, então ele pode usar a mesma área de novo.
export function comecarCorrecao({ registro, abertura, lista }) {
    comecar({ abertura, lista });
    const r = rascunho;
    r.corrigindo = {
        codigoTemp: registro.codigoTemp,
        motivo: String(registro.justificativa_controle || ''),
        encerrava: registro.tipo_registro === 'ENCERRAMENTO'
    };
    r.talhoes = [];
    r.carreadorAjustado = null;
    r.naoCabem = [];   // talhões que outros apontamentos já completaram depois: saem da correção (com aviso)
    if (r.fazenda) {
        let carreador = null;
        for (const t of lerTalhoes(registro.talhoes)) {
            if (t.num === '6666' && t.rateio) { carreador = t; continue; }
            if (r.talhoes.some(x => x.num === t.num)) continue;
            const item = novoItem(t.num);
            if (!item) { if (!r.faltou.includes(t.num)) r.faltou.push(t.num); continue; }
            if (item.maxArea <= FOLGA) { r.naoCabem.push(t.num); continue; }
            if (item.padrao <= FOLGA) item.alemDaOS = true;
            item.areaParcial = t.area > FOLGA ? Math.min(arred(t.area), item.maxArea) : item.maxArea;
            r.talhoes.push(item);
        }
        r.talhoes.sort((a, b) => Number(a.num) - Number(b.num));
        // O carreador rateado: volta proporcional; se a área enviada era outra (digitada), volta com ela
        const c = carreador && r.talhoes.length ? novoItem('6666') : null;
        if (c && c.maxArea > FOLGA) {
            r.talhoes.push(c);
            const rateio = carreadorRateado();
            if (rateio && Math.abs(rateio.proporcional - carreador.area) > 0.005) r.carreadorAjustado = arred(carreador.area);
        }
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(registro.data_prevista_inicio || ''))) {
        r.dataInicio = registro.data_prevista_inicio;
        r.dataFim = /^\d{4}-\d{2}-\d{2}$/.test(String(registro.data_prevista_fim || '')) ? registro.data_prevista_fim : registro.data_prevista_inicio;
    }
    const equipamentos = equipamentosDaOS(registro.equipamentos || registro.frota);
    if (equipamentos.length) r.equipamentos = equipamentos;
    r.insumos = (registro.produtos || []).filter(p => p.cod && p.cod !== '-').map(p => ({
        cod: String(p.cod), desc: p.desc, un: p.un, total: numeroParaMostrar(p.total), dose: numeroParaMostrar(p.dose)
    }));
    const pea = String(registro.pea || '').trim();
    if (pea) { r.pea = pea; r.origemDoPea = ''; }
    r.observacao = String(registro.observacao || '');
    return r;
}

// "7.69" → "7,69" (como aparece no campo; serve para o total e para a dose)
function numeroParaMostrar(valor) {
    const n = lerNumero(valor);
    return isNaN(n) ? '' : String(n).replace('.', ',');
}

// ---------- Talhões ----------

function talhaoDoCadastro(num) {
    if (!rascunho || !rascunho.fazenda) return null;
    return (rascunho.fazenda.talhoes || []).find(t => parseInt(t.talhao, 10) === parseInt(num, 10)) || null;
}

// Um talhão para a lista: quanto sobra dele nesta OS (o máximo) e com quanto ele vem (o padrão)
function novoItem(num) {
    const cadastro = talhaoDoCadastro(num);
    if (!cadastro) return null;
    const areaFisica = parseFloat(cadastro.area) || 0;
    const antes = rascunho.apontado[num] || 0;
    const maxArea = arred(Math.max(0, areaFisica - antes));
    const naOS = rascunho.daOS.get(num);
    const padrao = naOS === undefined ? maxArea : arred(Math.max(0, Math.min(naOS - antes, maxArea)));
    const foraDaOS = naOS === undefined && !(num === '6666' && rascunho.tinhaCarreador);
    return { num, areaFisica, maxArea, padrao, areaParcial: padrao, foraDaOS, alemDaOS: false };
}

// Os talhões da OS (em ordem), para a janela "Escolher na lista"
export function talhoesDaOS() {
    if (!rascunho) return [];
    const nums = [...rascunho.daOS.keys()].sort((a, b) => Number(a) - Number(b));
    if (rascunho.tinhaCarreador) nums.push('6666');
    return nums;
}

// Como está um talhão nesta OS: 'livre' (tem o que apontar; area = com quanto ele vem),
// 'feito' (a parte que a OS abriu já foi apontada, mas o talhão ainda tem área), 'completo'
// (o talhão inteiro já foi apontado nesta OS) ou 'sem-cadastro' (a fazenda não tem esse talhão)
export function estadoDoTalhao(num) {
    const item = novoItem(numDe(num));
    if (!item) return { tipo: 'sem-cadastro' };
    if (item.maxArea <= FOLGA) return { tipo: 'completo' };
    if (item.padrao <= FOLGA) return { tipo: 'feito', area: item.maxArea };
    return { tipo: 'livre', area: item.padrao };
}

// Os talhões da OS que já foram todos apontados e não estão marcados (o aviso de cima da lista)
export function feitosAgora() {
    return [...rascunho.daOS.keys()].sort((a, b) => Number(a) - Number(b))
        .filter(num => !estaMarcado(num) && ['feito', 'completo'].includes(estadoDoTalhao(num).tipo));
}

// Quantos talhões da OS ainda têm o que apontar (o carreador rateado não conta)
export function quantosFaltam() {
    return [...rascunho.daOS.keys()].filter(num => estadoDoTalhao(num).tipo === 'livre').length;
}

export function marcado(num) {
    return rascunho.talhoes.find(t => t.num === numDe(num)) || null;
}

export function estaMarcado(num) {
    return !!marcado(num);
}

// Marca um talhão (digitado ou tocado na janela). Devolve 'ok', 'nao-tem' (a fazenda não tem)
// ou 'completo' (já foi todo apontado nesta OS).
export function marcar(num) {
    const chave = numDe(num);
    if (estaMarcado(chave)) return 'ok';
    const item = novoItem(chave);
    if (!item) return 'nao-tem';
    if (item.maxArea <= FOLGA) return 'completo';
    // A parte que a OS abriu já foi apontada, mas o talhão ainda tem área: vem o que sobra dele
    if (item.padrao <= FOLGA) { item.areaParcial = item.maxArea; item.alemDaOS = true; }
    rascunho.talhoes.push(item);
    rascunho.talhoes.sort((a, b) => Number(a.num) - Number(b.num));
    return 'ok';
}

export function tirar(num) {
    const chave = numDe(num);
    rascunho.talhoes = rascunho.talhoes.filter(t => t.num !== chave);
    if (chave === '6666') rascunho.carreadorAjustado = null;
}

export function alternar(num) {
    if (estaMarcado(num)) { tirar(num); return 'ok'; }
    return marcar(num);
}

// "7, 8-9" → marca os talhões. Devolve { naoTem: [...], completos: [...] }
export function marcarPorTexto(texto) {
    const naoTem = [];
    const completos = [];
    for (const n of expandirIntervalos(texto)) {
        const resultado = marcar(n);
        if (resultado === 'nao-tem') naoTem.push(String(n));
        if (resultado === 'completo') completos.push(String(n));
    }
    return { naoTem, completos };
}

// A área feita num talhão (até o que sobra dele nesta OS)
export function mudarArea(num, valor) {
    const t = marcado(num);
    if (!t) return;
    const area = arred(lerNumero(valor));
    if (!(area > 0)) return;
    t.areaParcial = Math.min(area, t.maxArea);
}

// Volta o talhão para o que falta: o da OS (ou, fora da OS, o que sobra do talhão)
export function oQueFalta(num) {
    const t = marcado(num);
    if (t) t.areaParcial = t.foraDaOS || t.alemDaOS ? t.maxArea : t.padrao;
}

// ---------- Carreador (6666) ----------
// Marcado junto com outros talhões, ele entra rateado: proporcional à área marcada, até o que sobra
// dele nesta OS (igual ao app de hoje).

export function carreadorRateado() {
    if (!rascunho || !rascunho.fazenda) return null;
    const c = marcado('6666');
    if (!c || !rascunho.talhoes.some(t => t.num !== '6666')) return null;
    let areaSem6666 = 0;
    let area6666 = 0;
    for (const t of rascunho.fazenda.talhoes || []) {
        const area = parseFloat(t.area) || 0;
        if (parseInt(t.talhao, 10) === 6666) area6666 = area; else areaSem6666 += area;
    }
    const marcada = rascunho.talhoes.filter(t => t.num !== '6666').reduce((s, t) => s + t.areaParcial, 0);
    const proporcional = areaSem6666 > 0 ? Math.min(area6666 * marcada / areaSem6666, c.maxArea) : 0;
    const ajustada = rascunho.carreadorAjustado !== null;
    return {
        num: '6666 (Rateio)',
        maxArea: c.maxArea,
        proporcional,
        areaParcial: ajustada ? Math.min(rascunho.carreadorAjustado, c.maxArea) : proporcional,
        isParcial: ajustada
    };
}

// Carreador: digitar a área (null volta ao proporcional)
export function ajustarCarreador(valor) {
    if (valor === null) { rascunho.carreadorAjustado = null; return; }
    rascunho.carreadorAjustado = Math.max(0, arred(lerNumero(valor) || 0));
}

// Os talhões como vão no apontamento: os marcados e, no rateio, o carreador no lugar do 6666
export function talhoesMarcados() {
    if (!rascunho) return [];
    const rateio = carreadorRateado();
    const comuns = rascunho.talhoes.filter(t => !(rateio && t.num === '6666'));
    return rateio ? [...comuns, rateio] : comuns.slice();
}

export function areaTotal() {
    return arred(talhoesMarcados().reduce((s, t) => s + t.areaParcial, 0));
}

// A área como vai para o servidor ("4.75"): a soma com duas casas, igual ao app de hoje
export function areaTotalTexto() {
    return talhoesMarcados().reduce((s, t) => s + t.areaParcial, 0).toFixed(2);
}

// ---------- Equipamentos ----------

export function adicionarEquipamento(e) {
    if (rascunho.equipamentos.some(x => x.nome === e.nome)) return false;
    rascunho.equipamentos.push(e);
    return true;
}

export function tirarEquipamento(nome) {
    rascunho.equipamentos = rascunho.equipamentos.filter(e => e.nome !== nome);
}

// ---------- Insumos (o líder digita o total usado; a dose é o total dividido pela área) ----------

// Apontamento pela dose (28/12 no app de hoje, 29/12 aqui): nestas operações o líder digita a DOSE usada e o
// total sai da conta (dose × área, duas casas), como na abertura. Nas outras continua como sempre: ele digita
// o total usado e a dose sai da conta. Para pôr outra operação, é só acrescentar o código aqui (e no app de hoje).
const OPERACOES_APONTA_PELA_DOSE = ['1059'];   // 1059-1 APLIC ADUBO LIQ NITROG

export function apontaPelaDose() {
    const codigo = (String((rascunho && rascunho.abertura && rascunho.abertura.operacao) || '').trim().match(/^(\d+)/) || [])[1];
    return !!codigo && OPERACOES_APONTA_PELA_DOSE.includes(codigo);
}

// A operação usa insumo? Só não usa quando a ORIGEM dela é PRODUCAO (igual à abertura)
export function operacaoUsaInsumo() {
    const a = rascunho.abertura;
    const reg = listas().operacoes.find(o => o.centroCusto === a.centro_custo && o.operacao === a.operacao);
    const origem = String((reg && reg.origem) || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
    return origem !== 'PRODUCAO';
}

export function adicionarInsumo(ref) {
    if (rascunho.insumos.some(i => i.cod === String(ref.cod))) return false;
    rascunho.insumos.push({ cod: String(ref.cod), desc: ref.desc, un: ref.un, total: '', dose: '' });
    return true;
}

export function tirarInsumo(cod) {
    rascunho.insumos = rascunho.insumos.filter(i => i.cod !== String(cod));
}

export function mudarTotal(cod, texto) {
    const item = rascunho.insumos.find(i => i.cod === String(cod));
    if (item) item.total = String(texto);
}

export function mudarDose(cod, texto) {
    const item = rascunho.insumos.find(i => i.cod === String(cod));
    if (item) item.dose = String(texto);
}

// O total e a dose (números; 0 quando vazio). Pelo total (as operações em geral): o total é o digitado e a
// dose é o total ÷ a área deste apontamento. Pela dose (1059): a dose é a digitada e o total é dose × área.
export function totalDe(item) {
    if (apontaPelaDose()) return Number(totalPelaDose(item));
    const n = lerNumero(item.total);
    return isNaN(n) ? 0 : n;
}

export function doseDe(item) {
    if (apontaPelaDose()) return doseDigitada(item);
    const area = parseFloat(areaTotalTexto()) || 0;
    return area > 0 ? totalDe(item) / area : 0;
}

function doseDigitada(item) {
    const n = lerNumero(item.dose);
    return isNaN(n) ? 0 : n;
}

// dose × área com duas casas, em texto ("24.60"), igual à abertura e ao app de hoje
function totalPelaDose(item) {
    return (doseDigitada(item) * (parseFloat(areaTotalTexto()) || 0)).toFixed(2);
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

// ---------- Conferir, perguntar se termina e montar o pacote ----------

// O primeiro problema { campo, mensagem } ou null. No apontamento tudo é obrigatório (igual ao app de hoje),
// menos a observação; o PEA só no 1º apontamento da OS.
export function conferir() {
    const r = rascunho;
    const problema = (campo, mensagem) => ({ campo, mensagem });
    if (!r.fazenda) return problema('fazenda', 'A fazenda desta OS não está nas listas do app. Atualize as listas e tente de novo.');
    if (!talhoesMarcados().length) return problema('talhoes', 'Marque pelo menos um talhão.');
    if (!r.dataInicio) return problema('data', 'Escolha a data de execução.');
    if (!r.equipamentos.length) return problema('equipamentos', 'Adicione pelo menos um equipamento.');
    if (operacaoUsaInsumo() && !r.insumos.length) return problema('insumos', 'Adicione pelo menos um insumo.');
    if (r.peaObrigatorio && !String(r.pea || '').trim()) return problema('pea', 'É o 1º apontamento desta OS. Digite o número do PEA.');
    return null;
}

// A conta da pergunta "A OS termina com este apontamento?": o já apontado (lançado, em análise e na fila)
// e com quanto fica somando este
export function contaDoEncerramento() {
    const ja = rascunho.anteriores.reduce((s, o) => s + (parseFloat(o.area_total) || 0), 0);
    const previsto = parseFloat(rascunho.abertura.area_total) || 0;
    const soma = ja + areaTotal();
    return { ja, previsto, soma, pct: previsto > 0 ? Math.round(soma / previsto * 100) : null };
}

// O pacote (o mesmo "salvar_os" do app de hoje). encerrar: true = a OS termina com este apontamento.
export function montarPacote({ cracha, nome, encerrar }) {
    const r = rascunho;
    const a = r.abertura;
    const area = parseFloat(areaTotalTexto()) || 0;
    const totalTexto = x => { const n = lerNumero(x.total); return isNaN(n) ? '' : String(n); };
    const doseTexto = x => { const n = lerNumero(x.dose); return isNaN(n) ? '' : String(n); };
    const pelaDose = apontaPelaDose();
    return {
        action: r.corrigindo ? 'editar_rejeitada' : 'salvar_os',              // corrigindo: troca a versão rejeitada
        codigoTemp: r.corrigindo ? r.corrigindo.codigoTemp : codigoProvisorio(),   // (com o mesmo código, como hoje)
        codigoOS: a.codigoOS ? String(a.codigoOS) : '',   // o número da OS vem da abertura
        status_aprovacao: 'Em análise',
        tipo_registro: encerrar ? 'ENCERRAMENTO' : 'APONTAMENTO',
        os_origem: a.codigoTemp,
        programacao: 'SIM',
        carreador: '',
        data_solicitacao: r.dataSolicitacao,
        solicitante_cracha: cracha,
        solicitante_nome: nome,
        tipo_fazenda: a.tipo_fazenda || '',
        fa_codigo: r.fazenda.codigo,
        descricao_fazenda: r.fazenda.nome,
        centro_custo: a.centro_custo || '',
        operacao: a.operacao || '',
        data_prevista_inicio: r.dataInicio,
        data_prevista_fim: r.dataFim || r.dataInicio,
        observacao: String(r.observacao || '').trim(),
        pea: String(r.pea || '').trim(),
        area_total: areaTotalTexto(),
        talhoes: talhoesMarcados().map(t => `${t.num}:${t.areaParcial.toFixed(2)}ha`).join(', '),
        frota: r.equipamentos.map(e => e.colB ? `${e.nome} [${e.colB}]` : e.nome).join(', '),
        produtos: operacaoUsaInsumo()
            ? r.insumos.map(x => (pelaDose
                ? { cod: x.cod, desc: x.desc, un: x.un, dose: doseTexto(x), total: totalPelaDose(x) }   // 1059: a dose digitada e o total da conta
                : { cod: x.cod, desc: x.desc, un: x.un, dose: (area > 0 ? totalDe(x) / area : 0).toFixed(3), total: totalTexto(x) }))
            : [],
        vazao: ''   // a vazão é só da abertura
    };
}
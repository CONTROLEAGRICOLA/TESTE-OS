// =============================================================
// regras.js: as contas do app (sem tela nenhuma)
// =============================================================
// As mesmas regras do app de hoje, separadas das telas para dar para testar e reaproveitar.
import { lerData, codigoDe, emLista } from './util.js';

export const LANCADA = 'OS Lançada';
export const REJEITADA = 'Rejeitado';
export const CANCELADA_LIDER = 'Cancelado pelo líder';
export const CANCELADA_CONTROLE = 'Cancelado pelo controle';
export const NAO_SINCRONIZADA = '⚠️ OS NÃO SINCRONIZADA';   // guardada no celular, esperando internet (igual ao app de hoje)

export const NOMES_DOS_TIPOS = { LANCAMENTO: 'Abertura', APONTAMENTO: 'Apontamento', ENCERRAMENTO: 'Encerramento' };

export const cancelada = r => r.status_aprovacao === CANCELADA_LIDER || r.status_aprovacao === CANCELADA_CONTROLE;

// ---------- Textos que várias telas usam ----------

// "12:5.59ha, 6666 (Rateio):1.04ha" → [{ num: '12', area: 5.59, rateio: false }, { num: '6666', area: 1.04, rateio: true }]
export function lerTalhoes(texto) {
    return String(texto || '').split(',').map(t => t.trim()).filter(Boolean).map(t => {
        const [antes, depois = ''] = t.split(':');
        const num = parseInt(antes, 10);
        if (isNaN(num)) return null;
        return { num: String(num), area: parseFloat(depois.replace(/ha/i, '').replace(',', '.').trim()) || 0, rateio: /rateio/i.test(antes) };
    }).filter(Boolean);
}

// "4:12.40ha, 5:8.15ha, 6666 (Rateio):1.03ha" → "Talhões 4, 5 e carreador" ('' sem talhão)
export function talhoesEmTexto(texto) {
    const nomes = [...new Set(lerTalhoes(texto).map(t => (t.num === '6666' ? 'carreador' : t.num)))];
    if (!nomes.length) return '';
    const comuns = nomes.filter(n => n !== 'carreador').length;
    if (!comuns) return 'Carreador';
    return `${comuns > 1 ? 'Talhões' : 'Talhão'} ${emLista(nomes)}`;
}

// O número da OS: "OS 11376" ou "OS 11038 · 11052". O apontamento usa o da abertura (mae). '' = ainda sem número
export function numeroDe(r, mae = null) {
    const numero = String((r && r.codigoOS) || (mae && mae.codigoOS) || '').trim();
    return numero ? `OS ${numero.replace(/;/g, ' · ')}` : '';
}

// A data que vale de um registro: a do servidor, ou a do celular (o que está na fila)
export function dataDe(r) {
    return (r && (r.dataSincronizacao || r.data_solicitacao)) || '';
}

// ---------- As OS do líder ----------

// Uma abertura lançada com os apontamentos dela: quanto foi feito, quanto está esperando, se encerrou
export function montarOS(abertura, filhos) {
    const ordenados = filhos.slice().sort((a, b) => lerData(dataDe(a)) - lerData(dataDe(b)));
    const lancados = ordenados.filter(f => f.status_aprovacao === LANCADA);
    const esperando = ordenados.filter(f => f.status_aprovacao !== LANCADA && f.status_aprovacao !== REJEITADA);
    const somar = lista => lista.reduce((soma, f) => soma + (parseFloat(f.area_total) || 0), 0);

    const previsto = parseFloat(abertura.area_total) || 0;
    const feito = somar(lancados);
    const ultimo = ordenados[ordenados.length - 1];
    return {
        abertura,
        apontamentos: ordenados,
        previsto,
        feito,
        aguardando: somar(esperando),
        pctFeito: previsto > 0 ? Math.min(100, feito / previsto * 100) : 0,
        encerrada: lancados.some(f => f.tipo_registro === 'ENCERRAMENTO'),
        encerramentoPendente: esperando.some(f => f.tipo_registro === 'ENCERRAMENTO'),
        data: ultimo ? dataDe(ultimo) : dataDe(abertura)   // última movimentação
    };
}

// Uma abertura da lista com os apontamentos dela (o detalhe da OS). null se não achar a abertura.
export function osDaLista(lista, codigoDaAbertura) {
    const abertura = lista.find(r => r.codigoTemp === codigoDaAbertura && r.tipo_registro === 'LANCAMENTO');
    if (!abertura) return null;
    const filhos = lista.filter(r => r.tipo_registro !== 'LANCAMENTO' && String(r.os_origem || '') === String(codigoDaAbertura) && !cancelada(r));
    return montarOS(abertura, filhos);
}

// Separa a lista do líder em: em andamento, aguardando análise, rejeitadas, canceladas pelo controle e encerradas
export function montarGrupos(lista, canceladasVistas = []) {
    const filhosPorAbertura = new Map();
    for (const r of lista) {
        if (r.tipo_registro === 'LANCAMENTO' || !r.os_origem || cancelada(r)) continue;   // cancelado não entra na conta da OS
        if (!filhosPorAbertura.has(r.os_origem)) filhosPorAbertura.set(r.os_origem, []);
        filhosPorAbertura.get(r.os_origem).push(r);
    }
    const maeDe = r => lista.find(x => x.codigoTemp === r.os_origem);
    const grupos = { andamento: [], aguardando: [], rejeitadas: [], canceladas: [], encerradas: [] };

    for (const r of lista) {
        if (r.status_aprovacao === CANCELADA_LIDER) continue;   // o próprio líder cancelou: sai da lista
        if (r.status_aprovacao === CANCELADA_CONTROLE) {        // o controle cancelou: aparece até o líder tocar em "Entendi"
            if (!canceladasVistas.includes(r.codigoTemp)) grupos.canceladas.push({ registro: r, mae: maeDe(r), data: dataDe(r) });
            continue;
        }
        if (r.status_aprovacao === REJEITADA) { grupos.rejeitadas.push({ registro: r, mae: maeDe(r), data: dataDe(r) }); continue; }
        if (r.status_aprovacao !== LANCADA) { grupos.aguardando.push({ registro: r, mae: maeDe(r), data: dataDe(r) }); continue; }
        if (r.tipo_registro !== 'LANCAMENTO') continue;   // apontamento lançado aparece dentro da OS dele
        const os = montarOS(r, filhosPorAbertura.get(r.codigoTemp) || []);
        (os.encerrada ? grupos.encerradas : grupos.andamento).push(os);
    }
    for (const nome in grupos) grupos[nome].sort((a, b) => lerData(b.data) - lerData(a.data));   // mais novo primeiro
    return grupos;
}

// Os números do topo da Início. As rejeitadas e as canceladas pelo controle entram em "Pendentes" (Kaique, 22/12).
export function resumoDoLider(grupos) {
    const paraCorrigir = grupos.rejeitadas.length + grupos.canceladas.length;
    return {
        abertas: grupos.andamento.length,
        pendentes: grupos.aguardando.length + paraCorrigir,
        encerradas: grupos.encerradas.length,
        paraCorrigir
    };
}

// ---------- A programação da semana ----------

// Quanto falta abrir num talhão da programação (igual ao app de hoje).
// O servidor manda quanto já foi aberto (t.aberta, somando todas as OS) e por quem (t.abertaPor).
// O app limita pelo tamanho do talhão no cadastro: programado 15 ha num talhão de 14,98 conta 14,98.
export function situacaoDoTalhao(ordem, t, fazendas = []) {
    const faz = fazendas.find(f => String(f.codigo).trim() === String(ordem.fa).trim());
    const cad = faz ? (faz.talhoes || []).find(x => parseInt(x.talhao, 10) === parseInt(t.talhao, 10)) : null;
    const doTalhao = cad ? (parseFloat(cad.area) || 0) : 0;
    const programada = Number(t.area) > 0 ? Number(t.area) : doTalhao;   // sem área na programação = o talhão inteiro
    const limite = doTalhao > 0 ? Math.min(programada, doTalhao) : programada;
    const aberta = Number(t.aberta) || 0;
    const inteiro = t.abertoInteiro || (t.abertaPor && t.aberta === undefined);   // servidor antigo: qualquer abertura fecha o talhão
    const falta = inteiro ? 0 : Math.max(0, Math.round((limite - aberta) * 100) / 100);
    const fechado = !!t.abertaPor && falta < 0.01;
    return {
        cad, doTalhao, aberta, falta, fechado,
        parcial: !!t.abertaPor && !fechado,   // já abriram uma parte, ainda falta
        quem: t.abertaPor || '',
        livre: !t.status && !fechado,
        colhendo: !!t.status && !fechado
    };
}

// O que identifica uma ordem da programação: fazenda + operação + centro de custo (+ o programa).
// Serve para comparar ordens que vieram de leituras diferentes da programação guardada.
export function chaveDaOrdem(ordem) {
    if (!ordem) return '';
    return [ordem.fa, ordem.operacao, ordem.centroCusto, ordem.programa || ''].map(x => String(x || '').trim()).join('|');
}

// As ordens que aparecem para o líder:
//   - tratos e fertirrigação: na ordem da sequência e, no empate, pela fazenda;
//   - aérea (29/12, igual ao app de hoje e ao servidor desde 28/12): depois das outras, na sequência dela
//     (3 → 3,1 → 3,2: a ordem do avião e do drone), passando por cima das operações. Sem sequência (subiu
//     antes de 28/12), no fim; sequência igual fica na ordem em que veio do servidor (a da aba).
// Sem sequência, nas outras, também vai para o fim.
export function ordensDaSemana(dados) {
    const ordens = ((dados && dados.ordens) || []).filter(o => o.usaLista !== false);
    const daAerea = o => (o.programa === 'AEREA' ? 1 : 0);
    const seq = o => (Number(o.seq) > 0 ? Number(o.seq) : Number.MAX_VALUE);
    return ordens.slice().sort((a, b) => daAerea(a) - daAerea(b) || seq(a) - seq(b)
        || (daAerea(a) ? 0 : String(a.fazenda).localeCompare(String(b.fazenda), 'pt-BR')));
}

// A sequência como o líder vê (igual ao app de hoje): 3 → "3ª"; 3.1 → "3,1" (com casa decimal, sem o "ª",
// como no Excel da aérea). Duas casas no máximo (3.10000001 → "3,1").
export function seqCurta(seq) {
    const n = Math.round(Number(seq) * 100) / 100;
    return Number.isInteger(n) ? n + 'ª' : String(n).replace('.', ',');
}

// Para o meio de uma frase: "3ª" ou "sequência 3,1" ("na 3ª da programação", "na sequência 3,1 da programação")
export function seqNaFrase(seq) {
    const s = seqCurta(seq);
    return s.endsWith('ª') ? s : 'sequência ' + s;
}

// A pré ordem que ficou gravada na OS (coluna PRE_ORDEM), ou null
function preOrdemDa(abertura) {
    try {
        const p = typeof abertura.pre_ordem === 'string' ? JSON.parse(abertura.pre_ordem || 'null') : abertura.pre_ordem;
        return (p && p.ordem) || null;
    } catch (erro) {
        return null;
    }
}

// As OS deste líder que foram abertas por esta ordem da programação
function osDaOrdem(ordem, osLancadas) {
    return osLancadas.filter(os => {
        const p = preOrdemDa(os.abertura);
        return p && String(p.fa).trim() === String(ordem.fa).trim()
            && codigoDe(p.operacao) === String(ordem.operacao).trim()
            && codigoDe(p.cc) === String(ordem.centroCusto).trim();
    });
}

// O status de uma ordem na Início: 'Concluído', 'Aberto', 'Em colheita' ou 'A abrir'
//   Concluído   = todos os talhões abertos e as OS dele, abertas por esta ordem, já encerradas
//   Aberto      = já abriram (tudo ou uma parte)
//   Em colheita = nada aberto e os talhões ainda em colheita
//   A abrir     = nada aberto e dá para abrir
export function statusDaOrdem(ordem, fazendas, grupos) {
    const situacoes = (ordem.talhoes || []).map(t => situacaoDoTalhao(ordem, t, fazendas));
    const algumAberto = situacoes.some(s => s.fechado || s.parcial);
    const algumLivre = situacoes.some(s => s.livre);
    if (!algumAberto) return !algumLivre && situacoes.some(s => s.colhendo) ? 'Em colheita' : 'A abrir';
    if (!algumLivre && grupos) {
        const dele = osDaOrdem(ordem, [...grupos.andamento, ...grupos.encerradas]);
        if (dele.length && dele.every(os => os.encerrada)) return 'Concluído';
    }
    return 'Aberto';
}

// Quantas ordens ainda têm o que abrir
export function quantasParaAbrir(ordens, fazendas) {
    return ordens.filter(o => (o.talhoes || []).some(t => situacaoDoTalhao(o, t, fazendas).livre)).length;
}
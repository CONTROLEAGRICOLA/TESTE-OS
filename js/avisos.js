// =============================================================
// avisos.js: o que mudou nas OS do líder desde a última vez (a tela do sino)
// =============================================================
// O servidor não guarda "avisos". A cada vez que as OS chegam, o app compara com a última lista
// que viu e anota o que mudou: OS lançada, apontamento lançado e OS encerrada. A programação nova
// é anotada quando muda a data de envio dela. Decidido com o Kaique (23/12): esses quatro entram.
// Fica guardado no celular, um por crachá (avisos_<crachá>), os últimos 30 dias.
// As rejeitadas e as canceladas pelo controle não ficam aqui: a tela do sino mostra as que estão
// assim agora, no "Para resolver" (somem quando o líder corrige, cancela ou toca em Entendi).
import { lerJSON, gravarJSON } from './guardado.js';
import { LANCADA, numeroDe, talhoesEmTexto } from './regras.js';
import { ha } from './util.js';

const CHAVE = cracha => 'avisos_' + cracha;
const QUANTOS_GUARDA = 40;
const DIAS_QUE_GUARDA = 30;

// { foto: { códigoTemp: status }, programacao: data de envio, lista: [aviso] } ou null (nunca viu nada)
function ler(cracha) {
    const guardado = lerJSON(CHAVE(cracha), null);
    return guardado && typeof guardado === 'object' && !Array.isArray(guardado) ? guardado : null;
}

// Grava (sem os avisos velhos demais). mudou: a lista de avisos mudou (a Início redesenha o número do sino)
function gravar(cracha, dados, mudou) {
    const limite = Date.now() - DIAS_QUE_GUARDA * 86400000;
    dados.lista = (dados.lista || []).filter(a => a && a.quando >= limite).sort((a, b) => b.quando - a.quando).slice(0, QUANTOS_GUARDA);
    gravarJSON(CHAVE(cracha), dados);
    if (mudou) window.dispatchEvent(new CustomEvent('avisos-mudaram'));
}

// ---------- Anotar o que mudou ----------

// Chegou a lista das OS do servidor: o que virou "OS Lançada" desde a última lista vira aviso.
// Na primeira vez neste celular, só guarda como está (senão tudo que já foi lançado viraria aviso).
export function anotarOS(cracha, lista) {
    const antes = ler(cracha) || {};
    const foto = {};
    for (const r of lista) if (r && r.codigoTemp) foto[r.codigoTemp] = r.status_aprovacao || '';
    if (!antes.foto) {
        gravar(cracha, { ...antes, foto }, false);
        return;
    }
    const agora = Date.now();
    const jaTem = new Set((antes.lista || []).map(a => a.id));
    const novos = [];
    for (const r of lista) {
        if (!r || r.status_aprovacao !== LANCADA || antes.foto[r.codigoTemp] === LANCADA) continue;
        const aviso = avisoDe(r, lista, agora);
        if (!jaTem.has(aviso.id)) novos.push(aviso);
    }
    gravar(cracha, { ...antes, foto, lista: [...novos, ...(antes.lista || [])] }, novos.length > 0);
}

// O aviso de uma linha que acabou de ser lançada
function avisoDe(r, lista, quando) {
    const mae = r.os_origem ? lista.find(x => x.codigoTemp === r.os_origem) : null;
    const numero = numeroDe(r, mae) || 'OS';
    const onde = [r.descricao_fazenda || r.fa_codigo, r.operacao].filter(Boolean).join(' · ');
    const base = { codigoTemp: r.codigoTemp, os: r.tipo_registro === 'LANCAMENTO' ? r.codigoTemp : String(r.os_origem || ''), quando, visto: false };
    if (r.tipo_registro === 'LANCAMENTO') {
        return { ...base, id: 'os-lancada:' + r.codigoTemp, tipo: 'os-lancada', titulo: `${numero} lançada`, texto: `${onde ? onde + '. ' : ''}Já pode apontar.` };
    }
    const talhoes = talhoesEmTexto(r.talhoes);
    if (r.tipo_registro === 'ENCERRAMENTO') {
        // Sem talhão e sem área: o controle encerrou sem apontamento (o registro CTRL-...)
        const doControle = !talhoes && !(parseFloat(r.area_total) > 0);
        return { ...base, id: 'os-encerrada:' + r.codigoTemp, tipo: 'os-encerrada', titulo: `${numero} encerrada`,
            texto: `${onde ? onde + '. ' : ''}${doControle ? 'Encerrada pelo controle.' : 'O encerramento foi lançado.'}` };
    }
    return { ...base, id: 'apontamento-lancado:' + r.codigoTemp, tipo: 'apontamento-lancado', titulo: `Apontamento lançado · ${numero}`,
        texto: `${talhoes || 'Sem talhão'} · ${ha(r.area_total)} ha` };
}

// Chegou a programação: mudou a data de envio = programação nova (na primeira vez, só guarda a data)
export function anotarProgramacao(cracha, enviadaEm, paraAbrir) {
    if (!enviadaEm) return;
    const antes = ler(cracha) || {};
    if (antes.programacao === undefined || antes.programacao === null) {
        gravar(cracha, { ...antes, programacao: enviadaEm }, false);
        return;
    }
    if (antes.programacao === enviadaEm) return;
    const aviso = {
        id: 'programacao:' + enviadaEm, tipo: 'programacao', quando: Date.now(), visto: false, titulo: 'Programação nova',
        texto: paraAbrir > 0 ? `Chegou a programação da semana: ${paraAbrir} ${paraAbrir === 1 ? 'ordem' : 'ordens'} para abrir.` : 'Chegou a programação da semana.'
    };
    const lista = (antes.lista || []).filter(a => a.id !== aviso.id);
    gravar(cracha, { ...antes, programacao: enviadaEm, lista: [aviso, ...lista] }, true);
}

// ---------- Ler ----------

// Os avisos, o mais novo primeiro
export function lista(cracha) {
    const guardado = ler(cracha);
    return guardado && Array.isArray(guardado.lista) ? guardado.lista.slice().sort((a, b) => b.quando - a.quando) : [];
}

// Quantos o líder ainda não viu (o número do sino, junto com as que estão para resolver)
export function quantosNovos(cracha) {
    return lista(cracha).filter(a => !a.visto).length;
}

// Saiu da tela do sino: o que ele viu deixa de ser novo
export function marcarVistos(cracha) {
    const guardado = ler(cracha);
    if (!guardado || !(guardado.lista || []).some(a => !a.visto)) return;
    guardado.lista = guardado.lista.map(a => ({ ...a, visto: true }));
    gravar(cracha, guardado, true);
}
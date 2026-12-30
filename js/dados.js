// =============================================================
// dados.js: busca no servidor e guarda no celular
// =============================================================
// As telas pedem os dados por aqui. Sem internet, elas usam o que ficou guardado (guardado.js).
import * as servidor from './servidor.js';
import * as guardado from './guardado.js';
import * as avisos from './avisos.js';
import { ordensDaSemana, quantasParaAbrir } from './regras.js';

// As regras de abertura que valem quando o servidor não manda nenhuma (igual ao app de hoje)
export const REGRAS_PADRAO = {
    obrigatorios: {
        justificativa: true, pea: false, fazenda: true, talhoes: true, data: true, centro_custo: true,
        operacao: true, equipamentos: true, insumos: true, dose: false, observacao: false
    },
    vazao: []
};

function lerRegras(regras) {
    if (!regras) return REGRAS_PADRAO;
    return {
        obrigatorios: { ...REGRAS_PADRAO.obrigatorios, ...(regras.obrigatorios || {}) },
        vazao: (regras.vazao || []).map(c => String(c).trim())
    };
}

// ---------- Listas do app (o "init") ----------

// As listas guardadas, já prontas para usar (nunca null)
export function listas() {
    const dados = guardado.listasGuardadas() || {};
    return {
        fazendas: dados.fazendas || [],
        insumos: dados.insumos || [],
        equipamentos: dados.equipamentos || [],
        operacoes: dados.operacoes || [],
        regras: lerRegras(dados.regras)
    };
}

export function temListas() {
    return !!guardado.listasGuardadas();
}

// Baixa as listas de novo. Regras null = o servidor não conseguiu ler agora: fica a que o celular já tinha.
let baixandoListas = null;
export function atualizarListas() {
    if (baixandoListas) return baixandoListas;   // já está baixando: espera a mesma
    baixandoListas = (async () => {
        try {
            const dados = await servidor.baixarListas();
            if (dados.regras === null) dados.regras = (guardado.listasGuardadas() || {}).regras || null;
            guardado.guardarListas(dados);
            return dados;
        } finally {
            baixandoListas = null;
        }
    })();
    return baixandoListas;
}

export function listasBaixadasEm() {
    return guardado.listasBaixadasEm();
}

// ---------- As OS do líder ----------

// A lista que o app usa: o que está na fila do celular (ainda não enviado) + o que veio do servidor
export function minhasOS(cracha) {
    const fila = guardado.filaGuardada().filter(item => !item.solicitante_cracha || String(item.solicitante_cracha) === String(cracha));
    const naFila = new Set(fila.map(item => item.codigoTemp));
    const doServidor = guardado.minhasOSGuardadas(cracha).filter(r => !naFila.has(r.codigoTemp));
    return [...fila, ...doServidor];
}

export function jaTemMinhasOS(cracha) {
    return guardado.jaTemMinhasOS(cracha) || guardado.filaGuardada().length > 0;
}

// Uma busca de cada vez: se já está buscando, espera a mesma
let buscandoOS = null;   // { cracha, promessa }
let ultimaBuscaDasOS = { cracha: '', quando: 0 };   // a última que deu certo (a aba Minhas OS não busca de novo logo em seguida)
export function atualizarMinhasOS(cracha) {
    if (buscandoOS && buscandoOS.cracha === String(cracha)) return buscandoOS.promessa;
    const promessa = (async () => {
        try {
            const lista = await servidor.buscarMinhasOS(cracha);
            guardado.guardarMinhasOS(cracha, lista);
            avisos.anotarOS(cracha, lista);   // o que foi lançado ou encerrado desde a última vez vira aviso no sino
            ultimaBuscaDasOS = { cracha: String(cracha), quando: Date.now() };
            return minhasOS(cracha);
        } finally {
            if (buscandoOS && buscandoOS.promessa === promessa) buscandoOS = null;
        }
    })();
    buscandoOS = { cracha: String(cracha), promessa };
    return promessa;
}

// A busca das OS que está em andamento agora (ou null). O Apontar espera por ela antes de começar,
// para a conta do que já foi apontado usar a lista nova (igual ao app de hoje).
export function buscaDeOSEmAndamento(cracha) {
    return buscandoOS && buscandoOS.cracha === String(cracha) ? buscandoOS.promessa : null;
}

// As OS foram buscadas há menos de "segundos"?
export function minhasOSBuscadasHaPouco(cracha, segundos = 60) {
    return ultimaBuscaDasOS.cracha === String(cracha) && Date.now() - ultimaBuscaDasOS.quando < segundos * 1000;
}

export function canceladasVistas(cracha) {
    return guardado.canceladasVistas(cracha);
}

// "Entendi" numa OS cancelada pelo controle: ela sai da lista (fica guardado no celular, como no app de hoje)
export function marcarCanceladaVista(cracha, codigoTemp) {
    guardado.marcarCanceladaVista(cracha, codigoTemp);
}

// Muda o status de uma OS na lista guardada (ex.: o líder cancelou a rejeitada), sem esperar a próxima busca
export function mudarStatusGuardado(cracha, codigoTemp, status) {
    const lista = guardado.minhasOSGuardadas(cracha);
    if (!lista.some(r => r.codigoTemp === codigoTemp)) return;
    guardado.guardarMinhasOS(cracha, lista.map(r => (r.codigoTemp === codigoTemp ? { ...r, status_aprovacao: status } : r)));
}

// ---------- A programação da semana ----------

// { dados, guardadaEm } ou null
export function programacao(cracha) {
    return guardado.programacaoGuardada(cracha);
}

export async function atualizarProgramacao(cracha) {
    const dados = await servidor.buscarProgramacao(cracha);
    guardado.guardarProgramacao(cracha, dados);
    // Mudou a data de envio: aviso de programação nova no sino (com quantas ordens dá para abrir)
    avisos.anotarProgramacao(cracha, dados && dados.enviadaEm, quantasParaAbrir(ordensDaSemana(dados), listas().fazendas));
    return guardado.programacaoGuardada(cracha);
}

// Depois de enviar uma OS: busca de novo as OS e a programação (a ordem aberta muda de status)
// e avisa as telas que estão abertas (a Início redesenha com o que chegou)
export async function atualizarDepoisDeEnviar(cracha) {
    if (!navigator.onLine) return;
    await Promise.allSettled([atualizarMinhasOS(cracha), atualizarProgramacao(cracha)]);
    window.dispatchEvent(new CustomEvent('os-atualizadas'));
}
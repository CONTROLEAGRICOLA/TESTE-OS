// =============================================================
// guardado.js: o que fica salvo no celular (localStorage)
// =============================================================
// As chaves são AS MESMAS do app de hoje. Quando o app novo for para o lugar do antigo
// (mesmo endereço), o líder continua logado e a fila do que não foi enviado não se perde.

export const CHAVES = {
    passe: 'passe',                        // o passe que o servidor deu no login
    perfil: 'perfil',                      // LIDER, ADMIN...
    cracha: 'logged_cracha',
    nome: 'logged_nome',
    manter: 'permanecer_logado',           // 'true' = entra sozinho ao abrir o app
    listas: 'db_offline_master',           // fazendas, insumos, equipamentos, operações e regras (o "init")
    listasEm: 'db_offline_timestamp',      // quando as listas foram baixadas
    minhasOS: 'os_cache_gestao',           // as OS do líder (o "buscar_os")
    minhasOSDono: 'os_cache_gestao_dono',  // de qual crachá é essa lista
    fila: 'os_fila_offline',               // o que espera internet para enviar
    programacao: cracha => 'programacao_' + cracha,
    canceladasVistas: cracha => 'canceladas_vistas_' + cracha
};

// ---------- Ler e gravar ----------
// Texto puro (o passe, o crachá...) e JSON (as listas) ficam separados, como no app de hoje.

export function lerTexto(chave) {
    try { return localStorage.getItem(chave); } catch (erro) { return null; }
}

export function gravarTexto(chave, valor) {
    try { localStorage.setItem(chave, String(valor)); return true; } catch (erro) { return false; }
}

export function lerJSON(chave, padrao) {
    try {
        const texto = localStorage.getItem(chave);
        return texto === null ? padrao : JSON.parse(texto);
    } catch (erro) {
        return padrao;   // guardado quebrado: faz de conta que não tem
    }
}

export function gravarJSON(chave, valor) {
    try { localStorage.setItem(chave, JSON.stringify(valor)); return true; } catch (erro) { return false; }   // celular cheio: só não guarda
}

export function apagar(...chaves) {
    for (const chave of chaves) {
        try { localStorage.removeItem(chave); } catch (erro) { /* nada a fazer */ }
    }
}

// ---------- O que o app guarda ----------

// As listas do app: { fazendas, insumos, equipamentos, operacoes, regras } (null = nunca baixou)
export function listasGuardadas() {
    return lerJSON(CHAVES.listas, null);
}

export function guardarListas(dados) {
    gravarJSON(CHAVES.listas, dados);
    gravarTexto(CHAVES.listasEm, new Date().toLocaleString('pt-BR'));
}

export function listasBaixadasEm() {
    return lerTexto(CHAVES.listasEm) || '';
}

// As OS do líder guardadas no celular (só se forem deste crachá)
export function minhasOSGuardadas(cracha) {
    const dono = lerTexto(CHAVES.minhasOSDono);
    if (dono && dono !== String(cracha)) return [];
    return lerJSON(CHAVES.minhasOS, []);
}

// Já veio do servidor, alguma vez, a lista deste crachá? (para mostrar 0 em vez de "–")
export function jaTemMinhasOS(cracha) {
    return lerTexto(CHAVES.minhasOSDono) === String(cracha);
}

export function guardarMinhasOS(cracha, lista) {
    gravarJSON(CHAVES.minhasOS, lista);
    gravarTexto(CHAVES.minhasOSDono, cracha);
}

// A programação da semana guardada: { guardadaEm, dados } (null = nunca baixou)
export function programacaoGuardada(cracha) {
    return lerJSON(CHAVES.programacao(cracha), null);
}

export function guardarProgramacao(cracha, dados) {
    gravarJSON(CHAVES.programacao(cracha), { guardadaEm: new Date().toISOString(), dados });
}

// O que está esperando internet para enviar (os pacotes do salvar_os, como no app de hoje)
export function filaGuardada() {
    const fila = lerJSON(CHAVES.fila, []);
    return Array.isArray(fila) ? fila : [];
}

export function gravarFila(fila) {
    return gravarJSON(CHAVES.fila, fila);
}

// OS canceladas pelo controle em que o líder já tocou em "Entendi"
export function canceladasVistas(cracha) {
    const lista = lerJSON(CHAVES.canceladasVistas(cracha), []);
    return Array.isArray(lista) ? lista : [];
}

export function marcarCanceladaVista(cracha, codigoTemp) {
    const vistas = canceladasVistas(cracha);
    if (!vistas.includes(codigoTemp)) gravarJSON(CHAVES.canceladasVistas(cracha), [...vistas, codigoTemp]);
}
// =============================================================
// fila.js: as OS que esperam internet para ir para o servidor
// =============================================================
// Igual ao app de hoje (a mesma chave os_fila_offline): sem sinal, a OS fica guardada no celular
// com o status "⚠️ OS NÃO SINCRONIZADA" e vai sozinha quando a internet volta.
import * as guardado from './guardado.js';
import * as servidor from './servidor.js';
import { sessaoAtual } from './sessao.js';
import { NAO_SINCRONIZADA } from './regras.js';

export { NAO_SINCRONIZADA };   // o texto fica no regras.js (as telas da parte 4 também usam)

// Guarda (ou troca, se a mesma OS já estava) e devolve o pacote como ficou na fila.
// Vendo como um líder (modo administrador), a OS já entra com o crachá do administrador (o rastro vai junto).
export function guardarNaFila(pacote) {
    const item = { ...pacote, status_aprovacao: NAO_SINCRONIZADA };
    if (!item.admin_cracha) Object.assign(item, servidor.carimboDoAdmin() || {});
    delete item.passe;   // o passe não fica guardado junto da OS
    const fila = guardado.filaGuardada();
    const i = fila.findIndex(x => x.codigoTemp === item.codigoTemp);
    if (i >= 0) fila[i] = item; else fila.push(item);
    guardado.gravarFila(fila);
    window.dispatchEvent(new CustomEvent('fila-mudou'));
    return item;
}

// Quantas estão esperando (só as deste crachá)
export function quantasNaFila(cracha) {
    return guardado.filaGuardada().filter(x => !x.solicitante_cracha || String(x.solicitante_cracha) === String(cracha)).length;
}

// Manda o que está guardado. O que o servidor recusar de vez (ex.: OS encerrada) sai da fila;
// o que der erro fica para a próxima. Devolve { enviadas, recusadas: [texto], ficaram }.
let enviando = null;
export function enviarFila() {
    if (enviando) return enviando;   // já está mandando: espera a mesma
    enviando = (async () => {
        const fila = guardado.filaGuardada();
        const resultado = { enviadas: 0, recusadas: [], ficaram: 0 };
        if (!fila.length || !navigator.onLine) { resultado.ficaram = fila.length; return resultado; }
        const novaFila = [];
        for (const [i, original] of fila.entries()) {
            if (!sessaoAtual()) {   // o passe venceu no meio: o resto fica para depois do login
                novaFila.push(...fila.slice(i).map(x => ({ ...x, status_aprovacao: NAO_SINCRONIZADA })));
                break;
            }
            const item = { ...original, status_aprovacao: 'Em análise' };
            try {
                const res = await servidor.salvarOS(item);
                if (res.success) { resultado.enviadas++; continue; }
                if (res.recusada) {
                    const onde = [item.fa_codigo, item.descricao_fazenda].filter(Boolean).join(' - ') || 'Sem fazenda';
                    resultado.recusadas.push(`${onde} (${item.operacao || 'sem operação'}): ${res.error}`);
                    continue;
                }
                novaFila.push({ ...original, status_aprovacao: NAO_SINCRONIZADA });
            } catch (erro) {
                // Não conseguiu falar com o servidor: não adianta tentar as outras agora (cada uma
                // esperaria até 45 segundos). Ficam todas para a próxima tentativa.
                novaFila.push(...fila.slice(i).map(x => ({ ...x, status_aprovacao: NAO_SINCRONIZADA })));
                break;
            }
        }
        // Enquanto mandava, pode ter entrado OS nova na fila: ela fica
        const entraramAgora = guardado.filaGuardada().filter(x => !fila.some(f => f.codigoTemp === x.codigoTemp));
        guardado.gravarFila([...novaFila, ...entraramAgora]);
        resultado.ficaram = novaFila.length + entraramAgora.length;
        window.dispatchEvent(new CustomEvent('fila-mudou'));
        return resultado;
    })();
    enviando.finally(() => { enviando = null; }).catch(() => { });
    return enviando;
}
// =============================================================
// fundo.js: manda as OS guardadas mesmo com o app fechado
// =============================================================
// Funciona no Android (Chrome, Edge, Samsung Internet). Quando o líder sai do app com OS guardada,
// o app pede ao celular para mandar sozinho quando a conexão voltar (o "Background Sync" do navegador).
// Quem manda, com o app fechado, é o sw.js.
// O sw.js não consegue ler o localStorage. Por isso a fila, o passe e o endereço do servidor ficam
// copiados num banco do navegador (IndexedDB) que ele lê. A fila de verdade continua no localStorage,
// na mesma chave do app de hoje (os_fila_offline): esta cópia é só para o sw.js.
// No iPhone (Safari) esse recurso não existe: lá a OS vai quando o líder abre o app, como antes.
// O que o sw.js mandou (ou o servidor recusou) fica anotado no mesmo banco, e o app confere ao abrir.

const BANCO = 'os-clealco-fundo';   // o mesmo nome do sw.js
const LOJA = 'dados';
const ETIQUETA = 'mandar-fila';

// Este navegador consegue mandar com o app fechado?
export function funciona() {
    return 'serviceWorker' in navigator && 'SyncManager' in window && 'indexedDB' in window;
}

function abrirBanco() {
    return new Promise((resolver, falhar) => {
        const pedido = indexedDB.open(BANCO, 1);
        pedido.onupgradeneeded = () => pedido.result.createObjectStore(LOJA);
        pedido.onsuccess = () => resolver(pedido.result);
        pedido.onerror = () => falhar(pedido.error);
    });
}

// Faz uma mudança no banco numa transação só; devolve o que "aoTerminar" juntou
async function noBanco(modo, mexer) {
    const banco = await abrirBanco();
    try {
        return await new Promise((resolver, falhar) => {
            const transacao = banco.transaction(LOJA, modo);
            const resultado = mexer(transacao.objectStore(LOJA));
            transacao.oncomplete = () => resolver(resultado);
            transacao.onerror = () => falhar(transacao.error);
            transacao.onabort = () => falhar(transacao.error);
        });
    } finally {
        banco.close();
    }
}

// Copia a fila, o passe e o endereço do servidor para o sw.js. Sem passe (saiu do app), o sw.js não manda nada.
export async function espelhar({ fila, passe, url }) {
    if (!funciona()) return;
    try {
        await noBanco('readwrite', loja => {
            loja.put(fila, 'fila');
            loja.put(passe || null, 'passe');
            loja.put(url, 'url');
        });
    } catch (erro) { /* sem o banco: a OS vai só com o app aberto, como antes */ }
}

// Saiu do app com OS guardada: pede ao celular para mandar quando der
export async function pedirEnvioPeloFundo() {
    if (!funciona()) return;
    try {
        const registro = await navigator.serviceWorker.ready;
        await registro.sync.register(ETIQUETA);
    } catch (erro) { /* sem o sw.js ou sem permissão: a OS vai quando o app abrir */ }
}

// O que o sw.js mandou ou o servidor recusou com o app fechado: lê e apaga (o app mostra uma vez só)
// { enviadas: [codigoTemp], recusadas: [{ codigoTemp, texto }] }
export async function pegarResultados() {
    const vazio = { enviadas: [], recusadas: [] };
    if (!funciona()) return vazio;
    try {
        return await noBanco('readwrite', loja => {
            const saida = { enviadas: [], recusadas: [] };
            const enviadas = loja.get('enviadas');
            enviadas.onsuccess = () => { saida.enviadas = enviadas.result || []; };
            const recusadas = loja.get('recusadas');
            recusadas.onsuccess = () => { saida.recusadas = recusadas.result || []; };
            loja.delete('enviadas');
            loja.delete('recusadas');
            return saida;
        });
    } catch (erro) {
        return vazio;
    }
}
// =============================================================
// sw.js: faz o app abrir sem internet
// =============================================================
// Jeito "internet primeiro": com internet, sempre pega o arquivo novo (e guarda uma cópia);
// sem internet, usa a cópia guardada. Assim uma mudança no código aparece na hora,
// sem precisar limpar nada no celular.
// Os pedidos ao servidor (Apps Script) não passam por aqui: quem cuida deles é o app.
// A exceção é a fila com o app fechado (Android): o celular acorda este arquivo quando a conexão
// volta, e ele manda as OS guardadas (veja "Mandar a fila com o app fechado").
// E as notificações (parte 4): o aviso que o servidor manda pelo Firebase chega aqui, e este
// arquivo mostra a notificação (veja "Notificações", no fim).

const CACHE = 'os-clealco-novo-v22';   // troque o número quando quiser jogar fora as cópias antigas

const ARQUIVOS = [
    './',
    './index.html',
    './manifest.json',
    './logo.png',
    './css/base.css',
    './css/telas.css',
    './js/app.js',
    './js/util.js',
    './js/icones.js',
    './js/janela.js',
    './js/guardado.js',
    './js/sessao.js',
    './js/servidor.js',
    './js/dados.js',
    './js/regras.js',
    './js/abertura.js',
    './js/fila.js',
    './js/fundo.js',
    './js/apontamento.js',
    './js/avisos.js',
    './js/notificacoes.js',
    './js/deslizar.js',
    './js/puxar.js',
    './js/esqueleto.js',
    './js/dica.js',
    './js/telas/login.js',
    './js/telas/inicio.js',
    './js/telas/conta.js',
    './js/telas/em-breve.js',
    './js/telas/abrir-comum.js',
    './js/telas/abrir-janela.js',
    './js/telas/abrir-lista.js',
    './js/telas/pre-ordem.js',
    './js/telas/abrir-onde.js',
    './js/telas/abrir-operacao.js',
    './js/telas/abrir-enviar.js',
    './js/telas/comprovante.js',
    './js/telas/apontar.js',
    './js/telas/acoes-os.js',
    './js/telas/cartoes-os.js',
    './js/telas/minhas-os.js',
    './js/telas/detalhe-os.js',
    './js/telas/sino.js',
    './js/telas/relatorios.js',
    './js/telas/periodo.js',
    './js/telas/ver-como.js',
    './js/instalar.js',
    './js/toque.js',
    './fonts/inter-400.woff2',
    './fonts/inter-500.woff2',
    './fonts/inter-600.woff2',
    './fonts/inter-700.woff2',
    './fonts/inter-800.woff2'
];

// A letra (29/12) nunca muda: vem direto do celular, sem esperar a internet
const NUNCA_MUDA = /\/fonts\/[^/]+\.woff2$/;

// Instalou: guarda os arquivos do app
self.addEventListener('install', evento => {
    evento.waitUntil(
        caches.open(CACHE)
            .then(cache => cache.addAll(ARQUIVOS))
            .catch(() => { /* faltou algum arquivo: o resto vai sendo guardado conforme é usado */ })
            .then(() => self.skipWaiting())
    );
});

// Ligou: apaga as cópias de versões antigas DESTE app.
// 30/12: só as que começam com "os-clealco-novo-". No mesmo endereço pode ter outros apps com cópias
// guardadas (no GitHub, todos os repositórios da conta ficam em <conta>.github.io; no Live Server,
// todos os projetos ficam em 127.0.0.1:5500), e essas não são deste app para apagar.
const PREFIXO_DO_CACHE = 'os-clealco-novo-';
self.addEventListener('activate', evento => {
    evento.waitUntil(
        caches.keys()
            .then(nomes => Promise.all(nomes.filter(nome => nome.startsWith(PREFIXO_DO_CACHE) && nome !== CACHE).map(nome => caches.delete(nome))))
            .then(() => self.clients.claim())
    );
});

// Os endereços que são deste app (no Live Server pode ter outros projetos no mesmo endereço: esses ficam de fora)
const ESCOPO = new URL(self.registration.scope);
const DO_APP = new Set(ARQUIVOS.map(arquivo => new URL(arquivo, ESCOPO).href));

// Cada arquivo do app: tenta a internet; se não der, usa a cópia guardada
self.addEventListener('fetch', evento => {
    const pedido = evento.request;
    if (pedido.method !== 'GET') return;
    const url = new URL(pedido.url);
    url.search = '';
    url.hash = '';
    if (!DO_APP.has(url.href)) return;   // servidor, outros projetos: o navegador cuida

    if (NUNCA_MUDA.test(url.pathname)) {
        evento.respondWith(
            caches.match(pedido, { ignoreSearch: true }).then(guardada => guardada || fetch(pedido).then(resposta => {
                if (resposta.ok) {
                    const copia = resposta.clone();
                    caches.open(CACHE).then(cache => cache.put(pedido, copia));
                }
                return resposta;
            }))
        );
        return;
    }

    evento.respondWith(
        fetch(pedido)
            .then(resposta => {
                if (resposta.ok) {
                    const copia = resposta.clone();
                    caches.open(CACHE).then(cache => cache.put(pedido, copia));
                }
                return resposta;
            })
            .catch(async () => {
                const guardada = await caches.match(pedido, { ignoreSearch: true });
                if (guardada) return guardada;
                if (pedido.mode === 'navigate') return caches.match(new URL('./index.html', ESCOPO).href);   // abriu o app sem internet
                return new Response('', { status: 504, statusText: 'Sem internet' });
            })
    );
});

// =============================================================
// Mandar a fila com o app fechado (Background Sync: Chrome, Edge e Samsung no Android)
// =============================================================
// O app, quando o líder sai dele com OS guardada, pede ao celular um "mandar-fila". O celular chama
// isto aqui quando tiver conexão, mesmo com o app fechado. A fila, o passe e o endereço do servidor
// vêm do banco que o app copia (js/fundo.js). O que foi (ou o servidor recusou) fica anotado lá,
// e o app tira da fila dele e avisa o líder quando abrir. Se a conexão falhar, o celular tenta
// de novo mais tarde (algumas vezes; depois disso, a OS vai quando o app abrir).

const BANCO = 'os-clealco-fundo';   // o mesmo nome do js/fundo.js
const LOJA = 'dados';

function abrirBanco() {
    return new Promise((resolver, falhar) => {
        const pedido = indexedDB.open(BANCO, 1);
        pedido.onupgradeneeded = () => pedido.result.createObjectStore(LOJA);
        pedido.onsuccess = () => resolver(pedido.result);
        pedido.onerror = () => falhar(pedido.error);
    });
}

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

function lerDoBanco(chaves) {
    return noBanco('readonly', loja => {
        const saida = {};
        for (const chave of chaves) {
            const pedido = loja.get(chave);
            pedido.onsuccess = () => { saida[chave] = pedido.result; };
        }
        return saida;
    });
}

// Junta um item na lista anotada (enviadas ou recusadas), sem perder o que já estava
function anotar(chave, item) {
    return noBanco('readwrite', loja => {
        const pedido = loja.get(chave);
        pedido.onsuccess = () => loja.put([...(pedido.result || []), item], chave);
    });
}

self.addEventListener('sync', evento => {
    if (evento.tag === 'mandar-fila') evento.waitUntil(mandarFilaPeloFundo());
});

async function mandarFilaPeloFundo() {
    // O app está aberto na tela: ele mesmo manda (e mostra o recado)
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const naTela = janelas.find(janela => janela.visibilityState === 'visible');
    if (naTela) { naTela.postMessage({ tipo: 'tentar-fila' }); return; }

    const { fila, passe, url, enviadas, recusadas } = await lerDoBanco(['fila', 'passe', 'url', 'enviadas', 'recusadas']);
    if (!passe || !url) return;   // saiu do app: espera o próximo login
    const jaForam = new Set([...(enviadas || []), ...(recusadas || []).map(r => r.codigoTemp)]);
    const pendentes = (fila || []).filter(item => !jaForam.has(item.codigoTemp));
    let foram = 0;
    let ficou = false;
    try {
        for (const item of pendentes) {
            // Sem conexão, o fetch falha e o erro sobe: o celular tenta de novo mais tarde
            const resposta = await fetch(url, {
                method: 'POST',
                body: JSON.stringify({ ...item, status_aprovacao: 'Em análise', passe }),
                signal: AbortSignal.timeout(45 * 1000)
            });
            const json = await resposta.json();
            if (json.passeInvalido) return;   // o passe venceu: fica para depois do login
            if (json.success) { await anotar('enviadas', item.codigoTemp); foram++; continue; }
            if (json.recusada) {
                const onde = [item.fa_codigo, item.descricao_fazenda].filter(Boolean).join(' - ') || 'Sem fazenda';
                await anotar('recusadas', { codigoTemp: item.codigoTemp, texto: `${onde} (${item.operacao || 'sem operação'}): ${json.error}` });
                continue;
            }
            ficou = true;   // outro erro do servidor (ex.: planilha ocupada): fica para a próxima tentativa
        }
    } finally {
        if (foram) await avisarQueFoi(foram, janelas);
    }
    if (ficou) throw new Error('Ficou OS na fila: o celular tenta de novo mais tarde');
}

// Avisa o app (se estiver aberto em segundo plano) e, se o celular já deixou o app mandar
// notificações, mostra uma
async function avisarQueFoi(foram, janelas) {
    for (const janela of janelas) janela.postMessage({ tipo: 'fundo-enviou' });
    if (self.Notification && Notification.permission === 'granted') {
        await self.registration.showNotification('OS enviada para análise', {
            body: foram === 1 ? 'A OS guardada no celular foi enviada.' : `${foram} OS guardadas no celular foram enviadas.`,
            icon: new URL('./logo.png', ESCOPO).href,
            tag: 'fila-enviada'
        });
    }
}

// =============================================================
// Notificações (parte 4)
// =============================================================
// O servidor manda o aviso pelo Firebase (o mesmo do app de hoje) e ele chega aqui como "push",
// com o app aberto ou fechado. Este arquivo mostra a notificação e avisa o app, se estiver aberto
// (ele busca as OS de novo). Tocar na notificação abre o app na tela do sino; a do relatório
// ("Seu relatório chegou") abre a aba Relatórios (29/12).

self.addEventListener('push', evento => {
    let dados = {};
    try {
        dados = evento.data ? evento.data.json() : {};
    } catch (erro) {
        dados = { notification: { body: evento.data ? evento.data.text() : '' } };
    }
    const aviso = dados.notification || {};
    const extra = dados.data || {};
    const titulo = aviso.title || extra.title || 'OS Clealco';
    const texto = aviso.body || extra.body || 'Você tem um aviso novo.';
    const tela = /relat[oó]rio/i.test(titulo) ? 'relatorios' : 'avisos';
    evento.waitUntil((async () => {
        const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const janela of janelas) janela.postMessage({ tipo: 'push-chegou' });
        await self.registration.showNotification(titulo, {
            body: texto,
            icon: new URL('./logo.png', ESCOPO).href,
            tag: extra.tag || dados.fcmMessageId || undefined,
            data: { endereco: new URL('./index.html#' + tela, ESCOPO).href, tela }
        });
    })());
});

self.addEventListener('notificationclick', evento => {
    evento.notification.close();
    const endereco = (evento.notification.data && evento.notification.data.endereco) || new URL('./index.html#avisos', ESCOPO).href;
    const tela = (evento.notification.data && evento.notification.data.tela) || 'avisos';
    evento.waitUntil((async () => {
        const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        const doApp = janelas.find(janela => janela.url.startsWith(ESCOPO.href));
        if (doApp) {
            await doApp.focus();
            doApp.postMessage({ tipo: 'abrir-avisos', tela });
            return;
        }
        await self.clients.openWindow(endereco);
    })());
});
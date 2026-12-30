// =============================================================
// notificacoes.js: o celular avisar mesmo com o app fechado (Firebase, como no app de hoje)
// =============================================================
// O app pede ao Firebase o endereço deste celular (o "token") e manda para o servidor (salvar_token,
// o mesmo do app de hoje). Quando o controle lança, rejeita ou encerra uma OS, o servidor manda o
// aviso pelo Firebase, e quem mostra a notificação é o sw.js (o "push", no fim dele).
// O Firebase só é baixado quando precisa (ativar, ou conferir o endereço com internet), para o app
// abrir sem internet do mesmo jeito.
import * as servidor from './servidor.js';
import { lerTexto, gravarTexto } from './guardado.js';

// Os mesmos do app de hoje (não são senha: o Firebase Web usa assim)
const FIREBASE = {
    apiKey: 'AIzaSyD7D6yXV2YlCFX7iotnXUKlqUF9SCveOVc',
    authDomain: 'os-clealco.firebaseapp.com',
    projectId: 'os-clealco',
    storageBucket: 'os-clealco.firebasestorage.app',
    messagingSenderId: '175045739560',
    appId: '1:175045739560:web:14ac6b6e379e6ca9c7e11d'
};
const VAPID = 'BNgL56x4goAPaj2ccdRrr14bT_tEbfDDRvVkHk5qJo22Nt-cluGi4UohM_9LTncyCRDPeJYytVrEelv7M9Uisvc';
const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';

const chaveDoToken = cracha => 'push_token_' + cracha;   // a mesma chave do app de hoje

export function temSuporte() {
    return 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
}

// 'ativas', 'desligadas', 'bloqueadas' (o líder negou no navegador) ou 'sem-suporte'
export function situacao(cracha) {
    if (!temSuporte()) return 'sem-suporte';
    if (Notification.permission === 'denied') return 'bloqueadas';
    if (Notification.permission === 'granted' && lerTexto(chaveDoToken(cracha))) return 'ativas';
    return 'desligadas';
}

// O endereço deste celular no Firebase (o sw.js do app é quem recebe)
async function pegarToken() {
    const [{ initializeApp, getApps }, { getMessaging, getToken, isSupported }] = await Promise.all([
        import(SDK + 'firebase-app.js'),
        import(SDK + 'firebase-messaging.js')
    ]);
    if (!(await isSupported())) throw new Error('Este navegador não recebe notificações.');
    const app = getApps().length ? getApps()[0] : initializeApp(FIREBASE);
    const registro = await navigator.serviceWorker.ready;
    const token = await getToken(getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: registro });
    if (!token) throw new Error('O Firebase não devolveu o endereço deste celular.');
    return token;
}

// Manda o endereço para o servidor (só se mudou)
async function guardarNoServidor(cracha, token) {
    if (lerTexto(chaveDoToken(cracha)) === token) return;
    const res = await servidor.salvarTokenDasNotificacoes({ cracha, token });
    if (!res || !res.success) throw new Error((res && res.error) || 'O servidor não guardou o endereço deste celular.');
    gravarTexto(chaveDoToken(cracha), token);
}

// O botão "Ativar": pede a permissão ao navegador e guarda o endereço.
// Devolve { ok: true } ou { ok: false, motivo: 'sem-suporte' | 'sem-internet' | 'bloqueadas' | 'nao-deixou' | 'erro', erro }
export async function ativar(cracha) {
    if (!temSuporte()) return { ok: false, motivo: 'sem-suporte' };
    if (!navigator.onLine) return { ok: false, motivo: 'sem-internet' };
    let permissao = Notification.permission;
    if (permissao !== 'granted') permissao = await Notification.requestPermission();
    if (permissao !== 'granted') return { ok: false, motivo: permissao === 'denied' ? 'bloqueadas' : 'nao-deixou' };
    try {
        await guardarNoServidor(cracha, await pegarToken());
        return { ok: true };
    } catch (erro) {
        return { ok: false, motivo: 'erro', erro: erro && erro.message ? erro.message : String(erro) };
    }
}

// Ao entrar e ao abrir o app: se já estava liberado, confere se o endereço mudou (sem perguntar nada)
export async function conferir(cracha) {
    if (!cracha || !temSuporte() || Notification.permission !== 'granted' || !navigator.onLine) return;
    try {
        await guardarNoServidor(cracha, await pegarToken());
    } catch (erro) {
        /* sem sucesso agora: confere de novo na próxima vez que o app abrir */
    }
}
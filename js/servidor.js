// =============================================================
// servidor.js: toda conversa com o Apps Script passa por aqui
// =============================================================
// É o mesmo servidor do app de hoje: o app novo não precisa de nada novo no servidor.
import { sessaoAtual, sessaoDoLogin, apagarSessao } from './sessao.js';
import { nomeSemCracha } from './util.js';

export const URL_SERVIDOR = 'https://script.google.com/macros/s/AKfycbyQZWlJ8xGg-VqRLvWWPuowCQ2QUJg-CEXjW8oM_tEo7fqVsGOov2UZxU85snQtvyLp/exec';

// O servidor disse que o passe não vale mais (vencido ou derrubado): avisa o app, que volta para o login
function conferirPasse(json) {
    if (json && json.passeInvalido) {
        apagarSessao();
        window.dispatchEvent(new CustomEvent('passe-invalido'));
        throw new Error('Sua sessão venceu. Entre de novo.');
    }
}

// ---------- Sinal: o servidor está respondendo? ----------
// O navegador só sabe se o celular está ligado a alguma rede (navigator.onLine). Com sinal fraco ele
// continua "online", mas os pedidos não chegam. Por isso o app anota o resultado de cada pedido:
// não conseguiu falar com o servidor (não respondeu, caiu ou demorou demais) = "sem sinal",
// até um pedido dar certo. Quando muda, avisa o app ("conexao-mudou").
let semSinal = false;
function marcarSinal(falhou) {
    if (semSinal === falhou) return;
    semSinal = falhou;
    window.dispatchEvent(new CustomEvent('conexao-mudou'));
}

// 'online', 'sem-sinal' (tem rede, mas o servidor não respondeu) ou 'sem-internet' (sem rede nenhuma)
export function situacaoDaConexao() {
    if (!navigator.onLine) return 'sem-internet';
    return semSinal ? 'sem-sinal' : 'online';
}

// A rede voltou: começa do zero (o próximo pedido diz se o sinal está bom)
window.addEventListener('online', () => marcarSinal(false));

// O fetch de todos os pedidos: anota se o servidor respondeu
async function buscar(endereco, opcoes) {
    let resposta;
    try {
        resposta = await fetch(endereco, opcoes);
    } catch (erro) {
        if (navigator.onLine) marcarSinal(true);   // sem rede nenhuma, o selo já diz "Sem internet"
        throw erro;
    }
    marcarSinal(false);   // respondeu (mesmo que seja com erro): o sinal chegou
    return resposta;
}

// Lê a resposta. Se não vier JSON (servidor fora do ar, página de erro do Google), vira um erro claro.
async function lerResposta(resposta) {
    try {
        return await resposta.json();
    } catch (erro) {
        throw new Error('O servidor não respondeu direito. Tente de novo daqui a pouco.');
    }
}

// Pede dados (GET). O passe vai no endereço. Devolve a resposta inteira ({ success, dados, ... })
export async function pedir(action, parametros = {}, segundos = 20) {
    const sessao = sessaoAtual();
    const query = new URLSearchParams({ action, ...parametros });
    if (sessao) query.set('passe', sessao.passe);
    const resposta = await buscar(`${URL_SERVIDOR}?${query}`, { signal: AbortSignal.timeout(segundos * 1000) });
    const json = await lerResposta(resposta);
    conferirPasse(json);
    if (!json.success) throw new Error(json.error || 'O servidor não conseguiu responder.');
    return json;
}

// ---------- Modo administrador: o rastro (igual ao admin.js do app de hoje) ----------
// O que o administrador envia no nome de um líder leva admin_cracha / admin_nome / admin_em, e depois que
// o servidor confirma vai uma linha "AUDITORIA ADMIN" para a aba REPORTES (salvar_reporte), dizendo quem
// fez, o quê, em qual OS e em nome de qual líder. Vale também para o que ficou na fila e foi depois.
const ACOES_SEM_RASTRO = ['salvar_reporte', 'salvar_token', 'validar_login', 'init', 'entrar', 'sair', 'alterar_senha'];

// { admin_cracha, admin_nome, admin_em } quando o administrador está vendo como um líder; senão null
export function carimboDoAdmin() {
    const sessao = sessaoAtual();
    if (!sessao || !sessao.admin) return null;
    return {
        admin_cracha: sessao.admin.cracha,
        admin_nome: sessao.admin.nomeCurto,
        admin_em: new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
    };
}

// A linha de auditoria (sem esperar resposta; se falhar, a OS já foi do mesmo jeito)
export function registrarAuditoria(dados) {
    if (!dados || !dados.admin_cracha) return;
    const os = dados.codigoTemp || dados.os_origem || dados.codigoOS || '';
    const crachaDoLider = String(dados.solicitante_cracha || dados.cracha || '');
    const nomeDoLider = dados.solicitante_nome || dados.nome || '';
    const lider = crachaDoLider + (nomeDoLider ? ' - ' + nomeSemCracha(nomeDoLider, crachaDoLider) : '');
    const descricao = `ALTERADO PELO ADMIN ${dados.admin_cracha} - ${dados.admin_nome} em ${dados.admin_em} | ação: ${dados.action}`
        + (os ? ` | OS/código: ${os}` : '') + (lider ? ` | em nome do líder: ${lider}` : '');
    const login = sessaoDoLogin();
    const corpo = { action: 'salvar_reporte', cracha: dados.admin_cracha, nome: dados.admin_nome, tipo: 'AUDITORIA ADMIN', descricao };
    if (login) corpo.passe = login.passe;
    fetch(URL_SERVIDOR, { method: 'POST', body: JSON.stringify(corpo), keepalive: true }).catch(() => { });
}

// Envia um pacote (POST). O passe vai dentro do pacote. Devolve a resposta como veio
// (quem chamou confere o success: no login, o erro de senha vem aí dentro).
// O corpo vai como texto, sem cabeçalho de JSON: assim o navegador não faz a pergunta extra (CORS) que o Apps Script não responde.
export async function enviar(pacote, { passe, segundos = 30 } = {}) {
    const daSessao = sessaoAtual();
    const corpo = { ...pacote };
    const comRastro = !ACOES_SEM_RASTRO.includes(corpo.action);
    if (comRastro && !corpo.admin_cracha) Object.assign(corpo, carimboDoAdmin() || {});   // vendo como um líder
    const passeQueVai = passe || (daSessao && daSessao.passe);
    if (passeQueVai) corpo.passe = passeQueVai;
    const resposta = await buscar(URL_SERVIDOR, {
        method: 'POST',
        body: JSON.stringify(corpo),
        signal: AbortSignal.timeout(segundos * 1000)
    });
    const json = await lerResposta(resposta);
    conferirPasse(json);
    if (comRastro && corpo.admin_cracha && json && json.success) registrarAuditoria(corpo);
    return json;
}

// ---------- Os pedidos que o app faz ----------

// Login: { success, passe, perfil, cracha, solicitante, primeiroAcesso } ou { success: false, error }
export function entrar(cracha, senha) {
    return enviar({ action: 'entrar', user: cracha, pass: senha, onde: 'APP', aparelho: navigator.userAgent.slice(0, 120) },
        { segundos: 25 });
}

// Primeiro acesso: troca a senha (o passe do login vai junto)
export function trocarSenha(cracha, senhaAtual, novaSenha, passe) {
    return enviar({ action: 'alterar_senha', user: cracha, senhaAtual, novaSenha }, { passe });
}

// Saiu: avisa o servidor que este passe não vale mais (sem esperar resposta)
export function avisarSaida() {
    const sessao = sessaoAtual();
    if (!sessao || !navigator.onLine) return;
    fetch(URL_SERVIDOR, { method: 'POST', body: JSON.stringify({ action: 'sair', passe: sessao.passe }), keepalive: true }).catch(() => { });
}

// As listas do app: fazendas e talhões, insumos, equipamentos, operações e as regras de abertura
export async function baixarListas() {
    const json = await pedir('init', {}, 60);
    return json.dados;
}

// Todas as OS deste líder (aberturas, apontamentos e encerramentos)
export async function buscarMinhasOS(cracha) {
    const json = await pedir('buscar_os', { solicitante: cracha }, 25);
    return json.dados || [];
}

// Grava uma OS (abertura). Devolve a resposta como veio: { success, codigoTemp } ou { success: false, error, recusada }
export function salvarOS(pacote) {
    return enviar(pacote, { segundos: 45 });
}

// O líder desiste de corrigir uma rejeitada: no servidor ela vira "Cancelado pelo líder" (igual ao app de hoje).
// Devolve a resposta como veio: { success } ou { success: false, error }
export function cancelarSolicitacao({ codigoTemp, cracha, nome }) {
    return enviar({ action: 'cancelar_solicitacao', codigoTemp, cracha, nome }, { segundos: 30 });
}

// O PDF de uma OS lançada: { nome, base64 }. Sem PDF, o servidor responde "Esta OS ainda não tem PDF."
export async function buscarPDF(codigoTemp) {
    const json = await pedir('buscar_pdf', { codigoTemp }, 60);
    return { nome: json.nome || 'OS.pdf', base64: json.base64 || '' };
}

// Os relatórios (PDF) que o controle mandou para este líder, o mais novo primeiro (a mesma rota do app de hoje):
// [{ id, arquivo: "Relatório do líder - NOME - 28.12.pdf", enviado_em: "28/12/2026 16:05", enviado_por }]
export async function buscarMeusRelatorios(cracha) {
    const json = await pedir('meus_relatorios', { cracha }, 20);
    return json.dados || [];
}

// Um relatório: { nome, base64 }. O servidor só entrega se o relatório for deste crachá
export async function buscarRelatorio(id, cracha) {
    const json = await pedir('buscar_relatorio', { id, cracha }, 60);
    return { nome: json.nome || 'Relatório.pdf', base64: json.base64 || '' };
}

// Notificações: guarda no servidor o endereço deste celular no Firebase (o mesmo salvar_token do app de hoje).
// Vendo como um líder, não vai: o celular do administrador não pode virar o aparelho de notificações do líder.
export function salvarTokenDasNotificacoes({ cracha, token }) {
    const sessao = sessaoAtual();
    if (sessao && sessao.admin && String(cracha) !== String(sessao.admin.cracha)) {
        return Promise.resolve({ success: false, error: 'No modo administrador as notificações só podem ser ativadas no seu próprio perfil.' });
    }
    return enviar({ action: 'salvar_token', cracha, token, aparelho: navigator.userAgent.slice(0, 150) }, { segundos: 25 });
}

// Modo administrador: todo mundo da aba LOGIN (crachá e nome), para o "Ver como líder"
export async function buscarLideres() {
    const json = await pedir('buscar_lideres', {}, 25);
    return json.dados || [];
}

// A programação da semana deste líder: { ordens, ccsComLista, enviadaEm }
export async function buscarProgramacao(cracha) {
    const json = await pedir('minha_programacao', { cracha }, 20);
    return json.dados || { ordens: [] };
}
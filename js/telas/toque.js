// =============================================================
// toque.js: o botão responde no instante em que o dedo encosta (29/12, fluidez)
// =============================================================
// O navegador do celular espera um pouquinho antes de mostrar o "afundar" do toque (o :active do CSS),
// para ver se o dedo vai rolar a tela. Isso deixa o toque com cara de lento.
// Aqui o app marca o botão na hora em que o dedo encosta (a classe "apertado", com o mesmo visual do :active)
// e tira quando o dedo solta, sai ou começa a rolar (o navegador avisa com o pointercancel).
// O mouse não muda nada: no computador o :active do CSS já é na hora.

const ALVOS = 'a[href], button:not(:disabled), [role="button"]';
let apertado = null;

function soltar() {
    if (!apertado) return;
    apertado.classList.remove('apertado');
    apertado = null;
}

// O deslizar entre as abas começou (30/12): o toque virou gesto, o cartão não fica "apertado" indo embora
export function soltarApertado() {
    soltar();
}

document.addEventListener('pointerdown', evento => {
    if (evento.pointerType === 'mouse' || !evento.isPrimary) return;
    soltar();
    const alvo = evento.target instanceof Element ? evento.target.closest(ALVOS) : null;
    if (!alvo || alvo.closest('[inert]')) return;
    apertado = alvo;
    alvo.classList.add('apertado');
}, { passive: true });

document.addEventListener('pointerup', soltar, { passive: true });
document.addEventListener('pointercancel', soltar, { passive: true });   // o dedo começou a rolar (ou a passar para o lado)
document.addEventListener('scroll', soltar, { passive: true, capture: true });
window.addEventListener('blur', soltar);
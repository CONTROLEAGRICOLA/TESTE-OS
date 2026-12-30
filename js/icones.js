// =============================================================
// icones.js: os ícones do app (traço simples, sem emoji)
// =============================================================
// Cada ícone é uma lista de formas SVG. O desenho é montado com createElementNS,
// sem innerHTML, como o resto do app.

const NS = 'http://www.w3.org/2000/svg';

const DESENHOS = {
    casa: [['path', { d: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' }]],
    prancheta: [['rect', { x: 5, y: 4, width: 14, height: 17, rx: 2 }], ['path', { d: 'M9 4h6v3H9zM9 11h6M9 15h4' }]],
    relatorio: [['path', { d: 'M7 3h7l5 5v13H7z' }], ['path', { d: 'M14 3v5h5M10 13h6M10 17h4' }]],
    gota: [['path', { d: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z' }]],
    sino: [['path', { d: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z' }], ['path', { d: 'M10 21a2 2 0 0 0 4 0' }]],
    mais: [['path', { d: 'M12 5v14M5 12h14' }]],
    cronometro: [['circle', { cx: 12, cy: 13, r: 8 }], ['path', { d: 'M12 9v4l2.5 2M10 2h4' }]],
    seta: [['path', { d: 'm9 6 6 6-6 6' }]],
    voltar: [['path', { d: 'm15 6-6 6 6 6' }]],
    pontos: [['circle', { cx: 5, cy: 12, r: 1.4, fill: 'currentColor' }], ['circle', { cx: 12, cy: 12, r: 1.4, fill: 'currentColor' }],
        ['circle', { cx: 19, cy: 12, r: 1.4, fill: 'currentColor' }]],
    fechar: [['path', { d: 'M6 6l12 12M18 6 6 18' }]],
    alerta: [['path', { d: 'M12 3 2 20h20z' }], ['path', { d: 'M12 10v4M12 17h.01' }]],
    certo: [['path', { d: 'm5 12 5 5 9-10' }]],
    cracha: [['rect', { x: 3, y: 5, width: 18, height: 14, rx: 2 }], ['circle', { cx: 9, cy: 11, r: 2 }],
        ['path', { d: 'M6 16c.8-1.4 1.8-2 3-2s2.2.6 3 2M14 10h4M14 13h3' }]],
    cadeado: [['rect', { x: 4, y: 10, width: 16, height: 11, rx: 2 }], ['path', { d: 'M8 10V7a4 4 0 0 1 8 0v3' }]],
    olho: [['path', { d: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z' }], ['circle', { cx: 12, cy: 12, r: 3 }]],
    olhoFechado: [['path', { d: 'M3 3l18 18' }],
        ['path', { d: 'M10.6 5.1A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6' }],
        ['path', { d: 'M9.9 9.9a3 3 0 0 0 4.2 4.2' }]],
    pessoa: [['circle', { cx: 12, cy: 8, r: 4 }], ['path', { d: 'M4 21c0-4 4-6 8-6s8 2 8 6' }]],
    sair: [['path', { d: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4' }], ['path', { d: 'M16 17l5-5-5-5M21 12H9' }]],
    atualizar: [['path', { d: 'M20 11A8 8 0 0 0 5.3 6.3L4 8' }], ['path', { d: 'M4 3v5h5' }],
        ['path', { d: 'M4 13a8 8 0 0 0 14.7 4.7L20 16' }], ['path', { d: 'M20 21v-5h-5' }]],
    carregando: [['path', { d: 'M12 3a9 9 0 1 0 9 9' }]],
    calendario: [['rect', { x: 3, y: 5, width: 18, height: 16, rx: 2 }], ['path', { d: 'M16 3v4M8 3v4M3 10h18' }]],
    semInternet: [['path', { d: 'M2 8.8a15 15 0 0 1 4.3-2.7M9.5 5.2a15 15 0 0 1 12.5 3.6M5 12.6a10 10 0 0 1 3.1-1.9M15.2 11a10 10 0 0 1 3.8 1.6M8.5 16.4a5 5 0 0 1 7 0M12 20h.01M3 3l18 18' }]],
    lapis: [['path', { d: 'M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z' }], ['path', { d: 'm13.5 6.5 4 4' }]],
    busca: [['circle', { cx: 11, cy: 11, r: 7 }], ['path', { d: 'm20 20-3.5-3.5' }]],
    mapa: [['path', { d: 'M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z' }], ['path', { d: 'M9 4v13.5M15 6.5V20' }]],
    info: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M12 11v5M12 8h.01' }]],
    mensagem: [['path', { d: 'M21 11.5a8.4 8.4 0 0 1-12.3 7.5L3 21l2-5.7A8.4 8.4 0 1 1 21 11.5z' }]],
    enviar: [['path', { d: 'M22 2 11 13' }], ['path', { d: 'M22 2 15 22l-4-9-9-4z' }]],
    baixo: [['path', { d: 'm6 9 6 6 6-6' }]],
    baixar: [['path', { d: 'M12 4v11M7 10l5 5 5-5M5 20h14' }]],
    grade: [['rect', { x: 4, y: 4, width: 6, height: 6, rx: 1.5 }], ['rect', { x: 14, y: 4, width: 6, height: 6, rx: 1.5 }], ['rect', { x: 4, y: 14, width: 6, height: 6, rx: 1.5 }], ['rect', { x: 14, y: 14, width: 6, height: 6, rx: 1.5 }]],
    // A dica do dedo: as duas setas e o dedo (a bolinha) indo e voltando no meio
    deslizar: [['path', { d: 'M6 8.5 2.5 12 6 15.5M18 8.5l3.5 3.5-3.5 3.5' }], ['circle', { cx: 12, cy: 12, r: 2.6, class: 'dedo' }]],
    ferramenta: [['path', { d: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z' }]],
    // A ordem da lista (aba PDFs): uma seta descendo e outra subindo
    ordenar: [['path', { d: 'M8 5v14M4.5 15.5 8 19l3.5-3.5' }], ['path', { d: 'M16 19V5M12.5 8.5 16 5l3.5 3.5' }]]
};

// icone('sino') → <svg class="i">; tamanho: '' (22px), 'p' (16px) ou 'g' (28px)
export function icone(nome, tamanho = '') {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', tamanho ? `i ${tamanho}` : 'i');
    svg.setAttribute('aria-hidden', 'true');
    for (const [tag, atributos] of DESENHOS[nome] || []) {
        const forma = document.createElementNS(NS, tag);
        for (const nomeAtributo in atributos) forma.setAttribute(nomeAtributo, atributos[nomeAtributo]);
        svg.append(forma);
    }
    return svg;
}
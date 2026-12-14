/* Generador de códigos de barras Code 128 (juego B): letras, números y símbolos ASCII.
   Lo leen todos los lectores de código de barras comunes y la cámara del teléfono. */
'use strict';
const Code128 = (() => {
  // Anchos de barra/espacio de cada símbolo (valores 0–106). 106 = STOP.
  const P = [
    '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
    '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
    '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
    '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
    '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
    '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
    '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
    '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
    '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
    '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
    '114131','311141','411131','211412','211214','211232','2331112'
  ];
  const START_B = 104, STOP = 106;

  /** Devuelve la secuencia de anchos (barra, espacio, barra, ...) del texto. */
  function widths(text) {
    const vals = [START_B];
    for (const ch of String(text)) {
      const c = ch.charCodeAt(0);
      if (c < 32 || c > 126) throw new Error('Carácter no permitido en código de barras: ' + ch);
      vals.push(c - 32);
    }
    let sum = START_B;
    for (let i = 1; i < vals.length; i++) sum += vals[i] * i;
    vals.push(sum % 103, STOP);
    return vals.map(v => P[v]).join('').split('').map(Number);
  }

  /** SVG escalable del código (sin texto). */
  function svg(text, { height = 40, quiet = 10 } = {}) {
    const w = widths(text);
    let x = quiet, bars = '';
    w.forEach((n, i) => {
      if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${n}" height="${height}"/>`;
      x += n;
    });
    const total = x + quiet;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${height}" preserveAspectRatio="none" shape-rendering="crispEdges" class="barcode" role="img" aria-label="Código de barras ${text}"><rect width="${total}" height="${height}" fill="#fff"/><g fill="#000">${bars}</g></svg>`;
  }

  return { widths, svg };
})();
if (typeof module !== 'undefined') module.exports = Code128;

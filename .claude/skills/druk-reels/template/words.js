// Слова по одному: <div class="big y" data-words="1.2 1.5">ТЕГІН АРАҚ</div> — каждое слово выезжает снизу в свою секунду
// (секунды от начала сцены; не хватило времени — следующие слова идут через 0.15 с). Запускается до engine.js.
// Вложенный <span class="hl">два слова</span> выезжает целиком как одно «слово» и сохраняет свой стиль.
document.querySelectorAll('[data-words]').forEach(el => {
  const ts = el.dataset.words.trim().split(/\s+/).map(Number);
  const sfx = el.dataset.wsfx;
  const units = [];
  el.childNodes.forEach(n => {
    if (n.nodeType === 3) n.textContent.split(/\s+/).filter(Boolean).forEach(w => units.push({ text: w }));
    else units.push({ html: n.outerHTML });
  });
  el.innerHTML = units.map((u, i) => {
    const t = ts[i] ?? (ts[ts.length - 1] + 0.15 * (i - ts.length + 1));
    return `<span class="w" data-in="${t.toFixed(2)}" data-from="bottom" data-dist="46" data-dur="0.45"${sfx && i === 0 ? ` data-sfx="${sfx}" data-vol="0.08"` : ''}>${u.text ?? u.html}</span>`;
  }).join('');
});

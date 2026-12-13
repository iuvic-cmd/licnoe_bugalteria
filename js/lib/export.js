/* export.js — отчёт за месяц или год: сравнение с прошлым периодом, копирование, CSV для Excel, печать */
(function () {
  let len = 7, shift = 0;
  const box = document.createElement("div"); box.className = "card";
  document.querySelector(".container").appendChild(box);
  const period = back => { const d = new Date(); d.setDate(1);
    if (len === 7) d.setMonth(d.getMonth() + shift - back); else d.setFullYear(d.getFullYear() + shift - back);
    return UI.date.local(d).slice(0, len); };
  function sum(p) {
    const r = { inc: 0, exp: 0, cats: { expense: {}, income: {} } };
    Calc.ops().forEach(o => {
      if (!String(o.date).startsWith(p) || !r.cats[o.kind]) return;
      const k = o.cat || "Без категории", c = r.cats[o.kind];
      c[k] = UI.r2((c[k] || 0) + o.amount);
      if (o.kind === "income") r.inc += o.amount; else r.exp += o.amount;
    });
    return r;
  }
  function rows() {
    const a = sum(period(0)), b = sum(period(1));
    const out = [["Раздел", "Статья", period(0), period(1), "Разница"]];
    const add = (s, n, x, y) => out.push([s, n, UI.r2(x), UI.r2(y), UI.r2(x - y)]);
    add("Итого", "Доходы", a.inc, b.inc); add("Итого", "Расходы", a.exp, b.exp); add("Итого", "Баланс", a.inc - a.exp, b.inc - b.exp);
    [["expense", "Расходы"], ["income", "Доходы"]].forEach(([k, title]) =>
      Object.keys(Object.assign({}, b.cats[k], a.cats[k])).sort((x, y) => (a.cats[k][y] || 0) - (a.cats[k][x] || 0))
        .forEach(n => add(title, n, a.cats[k][n] || 0, b.cats[k][n] || 0)));
    return out;
  }
  const text = () => rows().slice(1).map(r => `${r[0]} · ${r[1]}: ${UI.fmt(r[2])} (было ${UI.fmt(r[3])})`).join("\n");
  function csv() {
    const cell = v => typeof v === "number" ? String(v).replace(".", ",") : '"' + String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"';
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + rows().map(r => r.map(cell).join(";")).join("\r\n")], { type: "text/csv" }));
    a.download = "otchet-" + period(0) + ".csv"; document.body.appendChild(a); a.click(); a.remove();
  }
  function draw() {
    const r = rows();
    box.innerHTML = `<h2>📤 Отчёт и выгрузка: ${period(0)}</h2>
      <p><button data-a="m">Месяц</button> <button data-a="y">Год</button> <button data-a="prev">‹</button> <button data-a="next">›</button></p>
      ${r.slice(1, 4).map(x => `<div style="display:flex;justify-content:space-between"><span>${x[1]}</span><b>${UI.fmt(x[2])} <small>(${x[4] > 0 ? "+" : ""}${UI.fmt(x[4])})</small></b></div>`).join("")}
      <p><button data-a="copy">Копировать</button> <button data-a="csv">CSV для Excel</button> <button data-a="print">Печать / PDF</button></p><small id="exMsg"></small>`;
    box.querySelectorAll("button").forEach(b => { b.className = "btn"; b.style.cssText = "width:auto;display:inline-block;margin:0 4px 4px 0"; });
  }
  box.onclick = e => {
    const a = e.target.dataset.a; if (!a) return;
    if (a === "csv") return csv();
    if (a === "print") return window.print();
    if (a === "copy") {
      const say = t => { box.querySelector("#exMsg").textContent = t; };
      return navigator.clipboard.writeText(text()).then(() => say("Скопировано"), () => say("Не удалось скопировать — используйте CSV"));
    }
    if (a === "m" || a === "y") { len = a === "m" ? 7 : 4; shift = 0; } else shift += a === "prev" ? -1 : 1;
    draw();
  };
  draw();
})();

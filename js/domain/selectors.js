/**
 * selectors.js — единые расчёты для всех страниц (Calc).
 * Страницы ничего не считают сами: берут цифры отсюда, поэтому не расходятся.
 * Читает через State / AppStorage, ничего не пишет.
 */
(function (global) {
    const num = v => Number(v) || 0;
    const sumBy = (a, f) => a.reduce((s, x) => s + f(x), 0);
    const catHas = (o, w) => String(o.cat || "").includes(w);

    // Операция журнала -> { date, kind: expense|income, cat, amount } или null (переводы, долги, цели и т.д. не считаются)
    function normOp(o) {
        if (!o || typeof o !== "object") return null;
        const date = String(o.data || o.date || "").slice(0, 10);
        const base = num(o.baz != null ? o.baz : o.summa);
        switch (o.tip) {
            case "Трата": return { date, kind: "expense", cat: o.kat, sub: o.pod || "", amount: base };
            case "Доход": return { date, kind: "income", cat: o.kat, sub: o.pod || "", amount: base };
            case "Кредитка":
                if (o.napr === "покупка") return { date, kind: "expense", cat: o.kat, sub: o.pod || "", amount: num(o.summa) };
                if (o.napr === "проценты") return { date, kind: "expense", cat: "💳 Проценты по кредиткам", amount: num(o.summa) };
                return null;
            case "Кредит":
            case "Ломбард":
                return o.napr === "платёж" && num(o.proc) > 0
                    ? { date, kind: "expense", cat: o.tip === "Кредит" ? "🏛 Проценты по кредитам" : "🥇 Проценты по ломбарду", amount: num(o.proc) }
                    : null;
            default: return null;
        }
    }
    const isExpense = o => !!o && o.kind === "expense";
    // Прочие доходы. «Зарплата» (основной доход) считается отдельно — см. salary
    const isIncome = o => !!o && o.kind === "income" && !String(o.cat || "").includes("Зарплата");
    const ops = () => State.getOps().map(normOp).filter(Boolean);

    // Зарплата (основной доход) за месяц = доходы категории «Зарплата». В бюджете считается отдельно от прочих доходов.
    const r2n = x => Math.round(x * 100) / 100;
    const salaryOps = ym => ops().filter(o => o.kind === "income" && o.date.startsWith(ym) && catHas(o, "Зарплата"));
    function salary(ym) {
        return { received: r2n(sumBy(salaryOps(ym), o => Math.abs(num(o.amount)))) };
    }

    // Всё за месяц ym ("ГГГГ-ММ")
    function month(ym) {
        const mOps = ops().filter(o => o.date.startsWith(ym));
        const expenseOps = mOps.filter(isExpense);
        const incomeOps = mOps.filter(isIncome);
        const sumAbs = list => sumBy(list, o => Math.abs(num(o.amount)));
        const expenses = sumAbs(expenseOps), income = sumAbs(incomeOps), sal = salary(ym).received;
        return {
            ym, salary: sal, expenseOps, incomeOps, expenses, income,
            totalIncome: r2n(sal + income), net: r2n(sal + income - expenses)
        };
    }

    // ===== Из «Плана»: общие функции (раньше жили в plan.html) =====
    const curYm = () => UI.date.month();
    const pnum = v => parseFloat(String(v || "").replace(/\s/g, "").replace(",", ".")) || 0;
    const isAuto = t => !!t.src && t.src !== "manual";
  // Приводим дату к YYYY-MM-DD (поддерживает и DD.MM.YYYY)
  function normDate(v) {
    const s = String(v || "").trim();
    const m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
    return s.slice(0, 10);
  }

  // ---- Факт из «Финансов» (поддерживает оба формата журнала) ----
  function planOps() {
    const conv = o => {
      const date = /^\d{4}-\d{2}$/.test(o.pm || "") ? o.pm + "-01" : normDate(o.data || o.date); // pm = «в план этого месяца»
      if (o.tip) {
        const base = Math.abs(+(o.baz != null ? o.baz : o.summa) || 0), s = Math.abs(+o.summa || 0);
        if (o.tip === "Трата") return { date, type: "exp", cat: o.kat || "", note: o.zametka || "", s: base };
        if (o.tip === "Кредитка") {
          if (o.napr === "покупка") return { date, type: "exp", cat: o.kat || "", note: o.zametka || "", s };
          if (o.napr === "платёж") return { date, type: "card", name: o.kat || "", s };
          return null;
        }
        if (o.tip === "Кредит" && o.napr === "платёж") return { date, type: "credit", name: o.kat || "", s };
        if (o.tip === "Ломбард" && o.napr === "платёж") return { date, type: "lombard", s };
        if (o.tip === "Долг" && o.napr === "вернул я") return { date, type: "debt", cat: o.kat || "", s };
        if (o.tip === "Доход") return { date, type: "inc", cat: o.kat || "", note: o.zametka || "", s: base };
        return null;
      }
      return null;
    };
    // oid/pt/raw/tip — для привязки операций к задачам плана (pt = «ГГГГ-ММ|id задачи»)
    return State.getOps().map(o => {
      const r = conv(o);
      if (r) { r.oid = o.id; r.pt = /^\d{4}-\d{2}\|.+$/.test(String(o.pt || "")) && !/\|(null|undefined)$/.test(String(o.pt)) ? String(o.pt) : ""; r.raw = String(o.data || o.date || "").slice(0, 16); r.tip = o.tip; r.ref = o.ref || null; r.hasPm = /^\d{4}-\d{2}$/.test(o.pm || ""); }
      return r;
    }).filter(Boolean);
  }
  // taskId (необязательно): если к задаче привязаны конкретные операции — факт = их сумма (в любом месяце даты);
  // привязанные к задаче операции не попадают в расчёт других задач.
  function autoFact(src, ym, OPS, taskId) {
    src = src || "";
    if (taskId != null) {
      const key = ym + "|" + taskId, L = OPS.filter(o => o.pt === key);
      if (L.length) return L.reduce((a, o) => a + o.s, 0);
    }
    const inM = OPS.filter(o => o.date.startsWith(ym) && !o.pt);
    if (src === "lombard" || src === "credit" || src === "card") return inM.filter(o => o.type === src).reduce((a, o) => a + o.s, 0);
    if (src.startsWith("credit:") || src.startsWith("card:")) {
      const tp = src.split(":")[0], name = src.slice(tp.length + 1).toLowerCase();
      return inM.filter(o => o.type === tp && String(o.name || "").toLowerCase() === name).reduce((a, o) => a + o.s, 0);
    }
    if (src.startsWith("reg:")) {
      const name = src.slice(4).toLowerCase();
      return inM.filter(o => o.type === "exp" && String(o.note || "").toLowerCase() === name).reduce((a, o) => a + o.s, 0);
    }
    // «cat:электричество|ноябрь» — категория + слово, которое должно быть в заметке операции
    const nameKw = x => { const i = x.indexOf("|"); return i < 0 ? [x.toLowerCase().trim(), ""] : [x.slice(0, i).toLowerCase().trim(), x.slice(i + 1).toLowerCase().trim()]; };
    const hasKw = (o, kw) => !kw || String(o.note || "").toLowerCase().includes(kw);
    const addM = (y, k) => { const [a, b] = y.split("-").map(Number), d = new Date(a, b - 1 + k, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
    if (src.startsWith("debt:")) {
      const who = src.slice(5).toLowerCase(), from = ym + "-01 00:00", to = addM(ym, 1) + "-01 00:00";
      return OPS.filter(o => o.type === "debt" && !o.pt && o.cat.toLowerCase().includes(who)
          && (o.hasPm ? o.date.startsWith(ym) : o.raw >= from && o.raw < to))
        .reduce((a, o) => a + o.s, 0);
    }
    if (src.startsWith("cat:")) {
      const [name, kw] = nameKw(src.slice(4));
      return inM.filter(o => o.type === "exp" && o.cat.toLowerCase().includes(name) && hasKw(o, kw)).reduce((a, o) => a + o.s, 0);
    }
    // «salary»: доходы категории «Зарплата», полученные в этом месяце
    if (src === "salary") {
        return OPS.filter(o => o.type === "inc" && !o.pt && String(o.cat || "").includes("Зарплата") && o.date.startsWith(ym))
            .reduce((a, o) => a + o.s, 0);
    }
    if (src.startsWith("inc:")) {
      const [name, kw] = nameKw(src.slice(4));
      return inM.filter(o => o.type === "inc" && o.cat.toLowerCase().includes(name) && hasKw(o, kw)).reduce((a, o) => a + o.s, 0);
    }
    return 0;
  }
  function finWanted() {
    const out = [];
    (AppStorage.get("kredity", []) || []).filter(k => +k.ostatok > 0).forEach(k => out.push({
      id: "fin_credit_" + k.id, title: "🏛 Кредит: " + k.nazvanie, plan: Math.round(+k.plat || 0),
      src: "credit:" + k.nazvanie, agg: "credit", name: k.nazvanie, note: k.den ? "Платёж до " + k.den + "-го" : ""
    }));
    (AppStorage.get("kartki", []) || []).filter(c => +c.dolg > 0).forEach(c => out.push({
      id: "fin_card_" + c.id, title: "💳 Карта: " + c.nazvanie,
      plan: Math.round(+c.min > 0 ? Math.min(+c.min, +c.dolg) : +c.dolg),
      src: "card:" + c.nazvanie, agg: "card", name: c.nazvanie,
      note: [c.den ? "Платёж до " + c.den + "-го" : "", +c.min > 0 ? "мин. " + UI.fmt(c.min) : ""].filter(Boolean).join(" · ")
    }));
    const lo = (AppStorage.get("lombard", []) || []).filter(b => +b.ostatok > 0.005);
    const info = AppStorage.get("lombard_info", {}) || {};
    const interest = Math.round(lo.reduce((a, b) => a + (+b.summa || 0), 0) * (+info.stavka || 0) / 100);
    if (lo.length && interest > 0) out.push({
      id: "fin_lombard", title: "🥇 Ломбард: проценты", plan: interest, src: "lombard", agg: "lombard",
      name: "ломбард", note: info.den ? "Платёж до " + info.den + "-го" : ""
    });
    (AppStorage.get("regulyarnye", []) || []).filter(r => r.tip === "Трата" && r.nazvanie).forEach(r => out.push({
      id: "fin_reg_" + r.nazvanie, title: "🔁 " + r.nazvanie, plan: Math.round(+r.summa || 0),
      src: "reg:" + r.nazvanie, agg: "", name: r.nazvanie, note: r.den ? r.den + "-го числа" : ""
    }));
    return out;
  }
    // Итоги плана месяца. «Осталось внести» — только по незакрытым задачам: закрытая задача
    // (галочка или факт не меньше плана) больше ничего не должна, даже если факт меньше плана.
    // Доход или расход? Блок доходов — по флагу income (true/false), а если флага нет (блок создан импортом списком или в старой
    // версии) — по названию («Доходы», «Зарплата», «Поступления»). Задача с источником «зарплата»/«доходы по категории»
    // — доход, даже если лежит в расходном блоке. Доходы в расходы плана никогда не входят.
    const INC_TITLE_RE = /^[^A-Za-zА-Яа-яЁё0-9]*(доход|зарплат|поступлен|приход|общий\s+кот[её]л|взнос)/i;   // «Общий котёл (10 000)» — это взносы В котёл, т.е. приход
    function isIncomeSection(sec) {
        if (!sec) return false;
        if (sec.income === true) return true;
        if (sec.income === false) return false;
        return INC_TITLE_RE.test(String(sec.title || ""));
    }
    function isIncomeTask(t, sec) {
        const src = String((t && t.src) || "");
        return isIncomeSection(sec) || src === "salary" || src.startsWith("inc:");
    }

    function planSummary(ym) {
        const pl = (AppStorage.get("plans", {}) || {})[ym];
        if (!pl) return null;
        const OPS = planOps();
        let plan = 0, fact = 0, covered = 0, count = 0;
        const open = [];
        // Блоки доходов (income:true) в расходы плана не входят — так же считает страница «План»
        pl.sections.forEach(sec => sec.tasks.filter(t => !isIncomeTask(t, sec)).forEach(t => {
            const linked = OPS.some(o => o.pt === ym + "|" + t.id), auto = isAuto(t) || linked, p = pnum(t.plan), f = auto ? Math.round(autoFact(t.src, ym, OPS, t.id)) : pnum(t.fact);
            const done = !!(t.done || (auto && p > 0 && f >= p));
            plan += p; fact += done && !f ? p : f; count++;
            covered += done ? p : Math.min(f, p);
            if (!done) open.push({ id: t.id, title: t.title, sec: sec.title || "", src: t.src || "", fin: !!t.fin, bud: t.bud === "on" || t.bud === "off" ? t.bud : "", bm: /^\d{4}-(0[1-9]|1[0-2])$/.test(String(t.bm || "")) ? t.bm : "", plan: p, fact: f, left: Math.max(0, p - f) });
        }));
        return { plan, fact, count, covered, diff: fact - plan, left: open.reduce((a, t) => a + t.left, 0), open };
    }

    // Незакрытые расходные задачи ВСЕХ планов, которые относятся к бюджету месяца m.
    // Месяц бюджета задачи = её поле bm («Месяц бюджета»), а если оно не задано — месяц самого плана.
    // Пример: задача «Газ» лежит в плане декабря, но bm = 2027-01 → в бюджет декабря не попадает, в бюджет января — попадает.
    // Факт и «закрыто» считаются по месяцу плана, где задача лежит (там же платят), поэтому оплаченная задача не дублируется.
    function planOpenForBudget(m) {
        const P = AppStorage.get("plans", {}) || {}, out = [];
        Object.keys(P).forEach(pm => {
            const pl = P[pm];
            if (!pl || !Array.isArray(pl.sections)) return;
            const mine = pm === m || pl.sections.some(sec => (sec.tasks || []).some(t => t && t.bm === m && !isIncomeTask(t, sec)));
            if (!mine) return;
            const PS = planSummary(pm);
            if (PS) PS.open.forEach(t => { if ((t.bm || pm) === m) out.push(Object.assign({}, t, { pm })); });
        });
        return out;
    }

    // Ломбард: проценты за месяц ym и сколько уже оплачено. Переплата процентов переходит на следующие месяцы.
    // proc_ym / proc_sum в lombard_info = последний месяц, в котором платили, и сумма процентов, оплаченная к нему.
    function lombard(ym) {
        ym = ym || curYm();
        const lo = (AppStorage.get("lombard", []) || []).filter(b => +b.ostatok > 0.005);
        const info = AppStorage.get("lombard_info", {}) || {};
        const base = lo.reduce((a, b) => a + (+b.summa || 0), 0);
        const pm = Math.round(base * (+info.stavka || 0)) / 100;
        let m = String(info.proc_ym || ""), sum = m ? (+info.proc_sum || 0) : 0, n = 0;
        while (m && m < ym && n++ < 600) {
            sum = Math.max(0, Math.round((sum - pm) * 100) / 100);
            const p = m.split("-").map(Number), d = new Date(p[0], p[1], 1);
            m = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
        }
        if (m > ym) sum = 0;
        const r2 = x => Math.round(x * 100) / 100;
        return { ym, hasLoan: lo.length > 0, base, rate: +info.stavka || 0, den: +info.den || 0, pm, paid: sum,
            due: Math.max(0, r2(pm - sum)), ahead: Math.max(0, r2(sum - pm)) };
    }

    // Платежи из «Финансов», которые пора внести (кредиты, карты, ломбард, регулярные траты)
    function paymentsDue() {
        const now = new Date(), ym = curYm(), dom = now.getDate(), dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const near = (den, lead) => den > 0 && dom >= Math.max(1, Math.min(den, dim) - lead);
        const late = den => dom > Math.min(den, dim);
        const out = [];
        // Задачи плана текущего месяца, отмеченные «выполнено», — по ним напоминание не нужно (платёж закрыт или относится к следующему месяцу)
        const closed = new Set();
        const pl = (AppStorage.get("plans", {}) || {})[ym];
        if (pl && Array.isArray(pl.sections)) pl.sections.forEach(sec => (sec.tasks || []).forEach(t => { if (t.done && t.src) closed.add(String(t.src)); }));
        (AppStorage.get("kredity", []) || []).filter(k => +k.ostatok > 0 && k.posl !== ym && near(+k.den, 5) && !closed.has("credit:" + k.nazvanie))
            .forEach(k => out.push({ icon: "🏛", title: k.nazvanie, sum: +k.plat || 0, den: +k.den, late: late(+k.den) }));
        (AppStorage.get("kartki", []) || []).filter(c => +c.dolg > 0 && c.posl !== ym && near(+c.den, 5) && !closed.has("card:" + c.nazvanie))
            .forEach(c => out.push({ icon: "💳", title: c.nazvanie, sum: +c.min > 0 ? Math.min(+c.min, +c.dolg) : +c.dolg, den: +c.den, late: late(+c.den) }));
        const lo = (AppStorage.get("lombard", []) || []).filter(b => +b.ostatok > 0.005);
        const info = AppStorage.get("lombard_info", {}) || {};
        const due = lombard(ym).due;
        if (lo.length && due > 0 && near(+info.den, 5) && !closed.has("lombard")) out.push({ icon: "🥇", title: "Ломбард: проценты", sum: due, den: +info.den, late: late(+info.den) });
        // Платёж, уже сделанный (в том числе заранее): трата той же категории и суммы, отнесённая к этому месяцу (по дате или «📋 В план месяца»)
        const opsAll = State.getOps() || [];
        const paidInMonth = r => opsAll.some(o => o && o.tip === "Трата" && o.kat === r.kat && Math.abs((+o.summa || 0) - (+r.summa || 0)) <= Math.max(1, (+r.summa || 0) * 0.02)
            && (/^\d{4}-\d{2}$/.test(o.pm || "") ? o.pm === ym : String(o.data || o.date || "").startsWith(ym)));
        (AppStorage.get("regulyarnye", []) || []).filter(r => r.tip === "Трата" && r.posl !== ym && near(+r.den, 3) && !closed.has("reg:" + r.nazvanie) && !paidInMonth(r))
            .forEach(r => out.push({ icon: "🔁", title: r.nazvanie, sum: +r.summa || 0, den: +r.den, late: late(+r.den) }));
        return out.sort((a, b) => a.den - b.den);
    }

    // ===== Бюджет месяца (единый расчёт для «Бюджета» и «Сегодня») =====
  // Служебные «категории» процентов входят в платежи по кредитам/картам/ломбарду — лимитов на них не ставим
  const SYS_CATS = ["💳 Проценты по кредиткам", "🏛 Проценты по кредитам", "🥇 Проценты по ломбарду"];
  // Бюджеты хранятся ПО МЕСЯЦАМ: budgets_m = { "ГГГГ-ММ": { limits: {категория: сумма}, cfg: {salary, extra, save} } }.
  // Нет записи за месяц = «бюджет не создан»: лимиты и параметры других месяцев не подтягиваются.
  const budgetsAll = () => { const b = AppStorage.get("budgets_m", {}); return b && typeof b === "object" && !Array.isArray(b) ? b : {}; };
  const budgetEntry = m => { const e = budgetsAll()[m]; return e && typeof e === "object" ? e : null; };
  const budgetExists = m => !!budgetEntry(m || curYm());
  const budgetMonths = () => Object.keys(budgetsAll()).filter(k => budgetEntry(k)).sort();
  function budgetCfg(m) {
    const c = (budgetEntry(m || curYm()) || {}).cfg || {};
    return {
      salary: c.salary == null || c.salary === "" ? null : UI.num(c.salary), extra: UI.num(c.extra), save: UI.num(c.save),
      // salMode: "avg" — среднее/заданное (по умолчанию), "actual" — фактически полученное за месяц
      extraNote: String(c.extraNote == null ? "" : c.extraNote).trim(),   // комментарий к прочим доходам
      salMode: c.salMode === "actual" ? "actual" : "avg",
      // extraMode: "auto" — больше из заданного и фактического (по умолчанию), "fact", "manual", "none"
      extraMode: ["fact", "manual", "none"].includes(c.extraMode) ? c.extraMode : "auto",
      // planTasks: учитывать незакрытые расходные задачи из «Плана» в обязательных платежах (по умолчанию выключено)
      planTasks: c.planTasks === true
    };
  }
  // Комментарии к лимитам: { категория: текст } (хранятся рядом с лимитами месяца, на расчёты не влияют)
  function budgetNotes(m) {
    const b = (budgetEntry(m || curYm()) || {}).notes || {}, o = {};
    Object.keys(b).forEach(k => { const t = String(b[k] == null ? "" : b[k]).trim(); if (t) o[k] = t; });
    return o;
  }
  function budgetLimits(m) {
    const b = (budgetEntry(m || curYm()) || {}).limits || {}, o = {};
    Object.keys(b).forEach(k => { if (UI.num(b[k]) > 0) o[k] = UI.num(b[k]); });
    return o;
  }
  // { "ГГГГ-ММ": { категория: сумма } } — по тем же правилам, что «Отчёты» (normOp)
  function expenseByMonth() {
    const out = {};
    ops().filter(isExpense).forEach(o => {
      const m = o.date.slice(0, 7); if (!m || !o.cat) return;
      const t = out[m] = out[m] || {};
      t[o.cat] = UI.r2((t[o.cat] || 0) + Math.abs(+o.amount || 0));
    });
    return out;
  }
  function expectedSalary(m, cfg) {
    const got = salary(m).received, cur = curYm();
    if (m < cur) return { v: got, src: "получено" };
    if (cfg.salMode === "actual") return { v: got, src: got > 0 ? "фактически получено" : "фактически: пока ничего не получено" };
    if (cfg.salary != null) return { v: Math.max(cfg.salary, m === cur ? got : 0), src: "задано вручную" };
    const prev = [1, 2, 3, 4, 5, 6].map(i => salary(UI.date.shift(cur, -i)).received).filter(v => v > 0).slice(0, 3);
    const avg = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : 0;
    if (m === cur && got > avg) return { v: got, src: "уже получено" };
    return { v: Math.round(avg), src: prev.length ? "среднее за " + prev.length + " мес." : "нет данных — задайте вручную" };
  }
  // Почему задачу плана НЕ нужно добавлять в «Платежи» второй раз (пустая строка — добавлять нужно).
  // Ручное решение пользователя (bud: "on" — учитывать всегда, "off" — не учитывать) важнее всех правил.
  //  • автозадачи «Финансов» (кредиты, карты, ломбард, регулярные) — они уже в строках «Обязательные платежи»;
  //  • задачи с теми же источниками (credit / card / lombard / reg:…), даже созданные вручную;
  //  • задачи по категории, на которую в этом месяце стоит лимит (cat:…) — они внутри лимита.
  function planTaskSkipReason(t, limits, fixedCats) {
    if (t.bud === "on") return "";
    if (t.bud === "off") return "исключена вручную";
    const src = String(t.src || "");
    if (t.fin) return "уже в платежах из «Финансов»";
    if (/^(credit|card|lombard)(:|$)/.test(src)) return "источник — кредиты, карты или ломбард (уже в платежах)";
    if (src.startsWith("reg:")) return "регулярный платёж (уже учтён)";
    if (src.startsWith("cat:")) {
      const name = src.slice(4).split("|")[0].toLowerCase().trim();
      const k = name && Object.keys(limits).find(x => x.toLowerCase().includes(name));
      if (k) return (fixedCats && fixedCats.has(k) ? "внутри обязательной категории «" : "внутри лимита «") + k.replace(/^[^A-Za-zА-Яа-яЁё0-9]+/, "").trim() + "»";
    }
    return "";
  }

  // Запас («Откладываю»): сколько за месяц реально ушло в кошельки целей (копилку) и сколько снято оттуда.
  // Кошельки целей берутся из celi (поле koshel). Перевод в такой кошелёк и операция «Цель/in» — отложено;
  // перевод/трата из него и «Цель/out» — снято.
  function reserve(ym) {
    ym = ym || curYm();
    const goals = AppStorage.get("celi", {}) || {};
    const ws = new Set(Object.keys(goals).map(k => (goals[k] && goals[k].koshel) || k));
    let inn = 0, out = 0;
    (State.getOps() || []).forEach(o => {
      if (!o || typeof o !== "object" || !String(o.data || o.date || "").startsWith(ym)) return;
      const s = +o.summa || 0;
      if (o.tip === "Перевод") { if (ws.has(o.kuda) && !ws.has(o.koshel)) inn += s; if (ws.has(o.koshel) && !ws.has(o.kuda)) out += s; }
      else if (o.tip === "Цель") { if (o.napr === "in") inn += s; else if (o.napr === "out") out += s; }
      else if (o.tip === "Трата" && ws.has(o.koshel)) out += s;
    });
    return { in: UI.r2(inn), out: UI.r2(out), net: UI.r2(inn - out), wallets: Array.from(ws) };
  }


    const POT_FILL_RE = /^[^A-Za-zА-Яа-яЁё0-9]*(общий\s+кот[её]л|взнос)/i;

    function isPotSection(sec) {
        if (!sec) return false;
        if (sec.pot === true) return true;
        return isIncomeSection(sec) && POT_FILL_RE.test(String(sec.title || ""));
    }

  function budget(m) {
    m = m || curYm();
    const exists = budgetExists(m), cfg = budgetCfg(m), limits = budgetLimits(m), notes = budgetNotes(m), today = UI.date.local(), cur = curYm();
    // откуда можно скопировать: ближайший ПРЕДЫДУЩИЙ месяц с бюджетом, иначе ближайший следующий
    const fixedCats = new Set(State.getFixedCats());   // «Обязательные платежи»: категории трат, которые идут в «Платежи», а не в лимиты
    const bms = budgetMonths().filter(k => k !== m), copyFrom = bms.filter(k => k < m).pop() || bms.filter(k => k > m)[0] || null;
    const dim = UI.date.daysIn(m);
    const dom = m < cur ? dim : m > cur ? 0 : +today.slice(8, 10);
    const daysLeft = m < cur ? 0 : m > cur ? dim : dim - dom + 1;
    const frac = dom / dim;

    const byM = expenseByMonth(), spent = byM[m] || {};
    // траты месяца по подкатегориям: { категория: [{name, spent}] } (операции без подкатегории — «без подкатегории»)
    const subsBy = {};
    ops().filter(isExpense).forEach(o => {
      if (!o.cat || o.date.slice(0, 7) !== m) return;
      const t = subsBy[o.cat] = subsBy[o.cat] || {}, k = o.sub || "";
      t[k] = UI.r2((t[k] || 0) + Math.abs(+o.amount || 0));
    });
    const subsOf = k => Object.keys(subsBy[k] || {}).map(n => ({ name: n || "без подкатегории", spent: subsBy[k][n] })).sort((a, b) => b.spent - a.spent);
    const sal = expectedSalary(m, cfg);
    const factIncome = month(m).income;
    const otherIncome = cfg.extraMode === "fact" ? factIncome : cfg.extraMode === "manual" ? cfg.extra : cfg.extraMode === "none" ? 0 : Math.max(cfg.extra, factIncome);
    const otherSrc = { auto: "больше из заданного и фактического", fact: "только фактические за месяц", manual: "только заданная сумма", none: "не учитываются" }[cfg.extraMode];
    const income = sal.v + otherIncome;

    // обязательные платежи (кредиты / карты / ломбард): план и факт как в «Плане»
    const OPS = planOps();
    const fixed = finWanted().filter(w => w.agg).map(w => {
      const fact = Math.round(autoFact(w.src, m, OPS));
      return { title: w.title, note: w.note, plan: w.plan, fact, left: Math.max(0, w.plan - fact) };
    });
    // регулярные траты: если у категории есть лимит — они уже внутри лимита, иначе считаем отдельно
    const regs = (AppStorage.get("regulyarnye", []) || []).filter(r => r.tip === "Трата" && r.nazvanie).map(r => ({
      title: "🔁 " + r.nazvanie, note: r.den ? r.den + "-го числа" : "", plan: Math.round(UI.num(r.summa)), kat: r.kat, inLimit: limits[r.kat] != null
    }));
    // задачи из «Плана» (если включено в параметрах): к платежам добавляется остаток по незакрытым расходным задачам
    // (блоки доходов в план расходов не входят — так же считает planSummary); уже учтённые выше пропускаются
    const planItems = [], planSkipped = [];
    if (cfg.planTasks) {
      planOpenForBudget(m).forEach(t => {
        if (t.left <= 0) return;
        const why = planTaskSkipReason(t, limits, fixedCats), row = { id: t.id, pm: t.pm, bm: t.bm, title: t.title, sec: t.sec, plan: t.plan, fact: t.fact, left: t.left, forced: t.bud === "on" };
        if (why) planSkipped.push(Object.assign(row, { why, manual: t.bud === "off" })); else planItems.push(row);
      });
    }
    const planSum = planItems.reduce((a, x) => a + x.left, 0);
    // «Обязательные» категории: лимит = резерв на платёж (идёт в «Платежи», а не в «Лимиты»), траты по категории гасят этот резерв
    // и не уменьшают «Можно в день». Категория с тратами, но без лимита, тоже показывается (резерв 0, всё — перерасход).
    const mand = Object.keys(limits).concat(Object.keys(spent).filter(k => limits[k] == null)).filter(k => fixedCats.has(k) && !SYS_CATS.includes(k)).map(k => {
      const plan = limits[k] || 0, fact = spent[k] || 0;
      return { name: k, note: notes[k] || "", plan, fact, left: Math.max(0, UI.r2(plan - fact)), over: Math.max(0, UI.r2(fact - plan)) };
    });
    const mandPlan = mand.reduce((a, x) => a + x.plan, 0), mandCovered = mand.reduce((a, x) => a + Math.min(x.fact, x.plan), 0);
    const mandLeft = mand.reduce((a, x) => a + x.left, 0), mandFact = mand.reduce((a, x) => a + x.fact, 0);
    const fixedPlan = fixed.reduce((a, x) => a + x.plan, 0) + regs.filter(r => !r.inLimit).reduce((a, x) => a + x.plan, 0) + planSum + mandPlan;
    // сколько платежей ещё предстоит внести: кредиты/карты/ломбард (план − факт) + обязательные категории + задачи Плана (там уже остаток)
    const payLeft = UI.r2(fixed.reduce((a, x) => a + x.left, 0) + mandLeft + planSum);
    const limitsSum = Object.keys(limits).filter(k => !fixedCats.has(k)).reduce((a, k) => a + limits[k], 0);
    const free = UI.r2(income - fixedPlan - limitsSum - cfg.save);

    const cats = Object.keys(limits).filter(k => !fixedCats.has(k)).map(k => {
      const s = spent[k] || 0, l = limits[k], p = s / l;
      const proj = frac >= 0.15 && m === cur ? s / frac : null;
      let st = "g";
      if (s >= l) st = "r"; else if (p >= 0.8 || (proj != null && proj > l)) st = "o";
      return { name: k, subs: subsOf(k), spent: s, limit: l, note: notes[k] || "", pct: Math.round(p * 100), proj, st, left: Math.max(0, l - s) };
    }).sort((a, b) => b.pct - a.pct);
    const noLimit = Object.keys(spent).filter(k => limits[k] == null && !SYS_CATS.includes(k) && !fixedCats.has(k))
      .map(k => ({ name: k, subs: subsOf(k), spent: spent[k] })).sort((a, b) => b.spent - a.spent);
    const totalSpent = UI.r2(Object.keys(spent).reduce((a, k) => a + spent[k], 0));
    const varLeft = cats.reduce((a, c) => a + c.left, 0);
    // Дневной лимит. Обычно = остаток лимитов / дней. Если включён учёт задач Плана, он не может быть больше того,
    // что реально остаётся после платежей и откладывания (доход − платежи − откладываю − уже потрачено):
    // так лимиты на ЖКХ и долги не «раздувают» сумму на день. В бюджете без перебора ничего не меняется.
    // Траты по обязательным категориям в пределах резерва уже входят в fixedPlan — второй раз не вычитаем (перерасход вычитаем)
    const availLeft = UI.r2(income - fixedPlan - cfg.save - (totalSpent - mandCovered));
    const perDayBase = daysLeft > 0 ? varLeft / daysLeft : 0;
    const dayCapped = !!cfg.planTasks && daysLeft > 0 && availLeft < varLeft;
    const perDay = dayCapped ? Math.max(0, availLeft) / daysLeft : perDayBase;

    // предложение лимитов: среднее по 3 предыдущим месяцам +5%
    const hist = [1, 2, 3].map(i => byM[UI.date.shift(m, -i)]).filter(Boolean), suggest = {};
    if (hist.length) {
      const all = new Set(); hist.forEach(h => Object.keys(h).forEach(k => all.add(k)));
      all.forEach(k => {
        if (SYS_CATS.includes(k) || limits[k] != null) return;
        const v = Math.ceil(hist.reduce((a, h) => a + (h[k] || 0), 0) / hist.length * 1.05 / 10) * 10;
        if (v >= 10) suggest[k] = v;
      });
    }
    return { m, exists, copyFrom, cfg, limits, dim, dom, daysLeft, frac, sal, otherIncome, otherSrc, factIncome, income, fixed, regs, planItems, planSkipped, planSum, mand, mandPlan, mandFact, mandLeft, payLeft, fixedPlan, limitsSum, save: cfg.save, free,
      cats, noLimit, totalSpent, varLeft, perDay, perDayBase, dayCapped, availLeft, suggest, histN: hist.length, fixedCats: Array.from(fixedCats) };
  }

  global.Calc = { normOp, ops, isExpense, isIncome, salary, month, lombard,
        planOps, autoFact, planSummary, planOpenForBudget, isIncomeSection, isIncomeTask, finWanted, paymentsDue, reserve, isPotSection, budget, budgetCfg, budgetLimits, budgetNotes, budgetExists, budgetMonths };
})(window);

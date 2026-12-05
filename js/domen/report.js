/**
 * report.js — расчёты для страницы «Отчёты» (итоги, прогноз, ряды для графиков, категории).
 * Чистые функции поверх итогов месяца Calc.month() и нормализованных операций Calc.ops(); DOM не трогают.
 */
(function (global) {
    const num = v => Number(v) || 0;
    const r2 = x => Math.round(x * 100) / 100;
    const abs = o => Math.abs(num(o.amount));

    // Сколько дней месяца ym уже прошло на дату now
    function passedDays(ym, now) {
        const [y, mo] = ym.split("-").map(Number), dim = new Date(y, mo, 0).getDate();
        const curKey = now.getFullYear() * 12 + now.getMonth(), viewKey = y * 12 + (mo - 1);
        return { passed: viewKey < curKey ? dim : viewKey > curKey ? 0 : now.getDate(), dim };
    }

    // Показатели месяца: средний расход в день, норма сбережений, крупнейшая трата
    function summary(M, now) {
        const { passed, dim } = passedDays(M.ym, now);
        const biggest = M.expenseOps.slice().sort((a, b) => abs(b) - abs(a))[0] || null;
        return {
            passed, dim,
            avgExpDay: passed > 0 ? M.expenses / passed : 0,
            avgIncDay: passed > 0 ? M.totalIncome / passed : 0,
            savePct: M.totalIncome > 0 ? Math.round(M.net / M.totalIncome * 100) : null,
            opsCount: M.expenseOps.length + M.incomeOps.length + (M.salary > 0 ? 1 : 0),
            biggest: biggest ? { cat: biggest.cat || "Без категории", date: biggest.date, amount: abs(biggest) } : null
        };
    }

    // Доходы и расходы по месяцам (последние n, не позже nowYm; пустые месяцы пропускаются, кроме текущего).
    // opsList — Calc.ops(): доход = все операции «Доход» (зарплата тоже), расход = траты и покупки по кредитке.
    function monthlyTotals(opsList, nowYm, n) {
        const by = {};
        opsList.forEach(o => {
            const m = o.date.slice(0, 7); if (!m) return;
            const t = by[m] = by[m] || { income: 0, expense: 0 };
            if (o.kind === "income") t.income += abs(o); else if (o.kind === "expense") t.expense += abs(o);
        });
        const keys = Object.keys(by).filter(k => k <= nowYm && (by[k].income > 0 || by[k].expense > 0 || k === nowYm)).concat(by[nowYm] ? [] : [nowYm])
            .filter((k, i, a) => a.indexOf(k) === i).sort().slice(-(n || 6));
        const get = k => by[k] || { income: 0, expense: 0 };
        return { keys, income: keys.map(k => r2(get(k).income)), expense: keys.map(k => r2(get(k).expense)) };
    }

    // Расходы и доходы по дням месяца: { days: ["01", ...], expense: [...], income: [...] } (только дни с операциями)
    function dailyTotals(opsList, ym) {
        const by = {};
        opsList.filter(o => o.date.startsWith(ym)).forEach(o => {
            const d = by[o.date] = by[o.date] || { income: 0, expense: 0 };
            if (o.kind === "income") d.income += abs(o); else if (o.kind === "expense") d.expense += abs(o);
        });
        const keys = Object.keys(by).sort();
        return { keys, days: keys.map(k => k.slice(8, 10)), expense: keys.map(k => r2(by[k].expense)), income: keys.map(k => r2(by[k].income)) };
    }

    // Дни с наибольшими расходами
    function topExpenseDays(expenseOps, n) {
        const by = {};
        expenseOps.forEach(o => { by[o.date] = (by[o.date] || 0) + abs(o); });
        return Object.keys(by).map(k => ({ date: k, total: r2(by[k]) })).filter(d => d.total > 0).sort((a, b) => b.total - a.total).slice(0, n || 5);
    }

    // Прогноз расходов на месяц по среднему за прошедшие дни. now — «сегодня».
    function forecast(ym, M, now) {
        const { passed, dim } = passedDays(ym, now), remain = dim - passed;
        const spent = M.expenses;
        const byAvg = passed > 0 ? spent + (spent / passed) * remain : spent;
        return { spent, passedDays: passed, daysInMonth: dim, byAvg: r2(byAvg), income: M.totalIncome, left: r2(M.totalIncome - byAvg) };
    }

    // Суммы по категориям (расходы или доходы), по убыванию
    function categoryTotals(list) {
        const cats = {};
        list.forEach(o => { const c = o.cat || "Без категории"; cats[c] = (cats[c] || 0) + Math.abs(num(o.amount)); });
        const entries = Object.entries(cats).sort((a, b) => b[1] - a[1]);
        return { list: entries, total: entries.reduce((a, [, v]) => a + v, 0) };
    }

    // Строка про начало журнала операций (чтобы не путать «нет расходов» и «журнал ещё не велся»)
    function journalNote(ym, opsList) {
        const firstEver = opsList.map(o => String(o.data || o.date || "").slice(0, 10)).filter(Boolean).sort()[0] || "";
        if (!firstEver) return { firstEver, kind: null };
        if (ym < firstEver.slice(0, 7)) return { firstEver, kind: "before" };
        if (ym === firstEver.slice(0, 7) && firstEver.slice(8) !== "01") return { firstEver, kind: "partial" };
        return { firstEver, kind: null };
    }

    global.Report = { summary, monthlyTotals, dailyTotals, topExpenseDays, forecast, categoryTotals, journalNote };
})(typeof window !== "undefined" ? window : globalThis);

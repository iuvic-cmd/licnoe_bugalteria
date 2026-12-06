/**
 * state.js — Единый доступ ко всем данным приложения.
 * Только этот файл знает точные ключи (кроме настроек).
 */
(function (global) {
    // Стандартный набор категорий и подкатегорий (для нового приложения и кнопки «Загрузить стандартный набор»).
    // Всё это можно менять в разделе «Категории»: добавлять, переименовывать, удалять.
    const DEFAULT_CATEGORIES = {
        "expense": [
            "🛒 Продукты",
            "🚌 Транспорт",
            "🎉 Развлечения",
            "🏠 Жильё",
            "💡 Коммуналка",
            "📱 Связь",
            "🩺 Здоровье",
            "👕 Одежда",
            "☕ Кафе",
            "📦 Прочее"
        ],
        "income": [
            "💼 Зарплата",
            "🎁 Подарки",
            "🪙 Прочее"
        ],
        "sub": {
            "expense": {
                "🛒 Продукты": [
                    "🥦 Овощи и фрукты",
                    "🥩 Мясо и рыба",
                    "🥛 Молочные продукты",
                    "🍞 Хлеб и выпечка"
                ],
                "🚌 Транспорт": [
                    "⛽ Бензин",
                    "🚕 Такси",
                    "🎫 Проездной / Билеты",
                    "🔧 Ремонт и обслуживание авто"
                ],
                "🎉 Развлечения": [
                    "🎬 Кино и театры",
                    "🎮 Игры и подписки",
                    "🍻 Встречи с друзьями",
                    "🎨 Хобби"
                ],
                "🏠 Жильё": [
                    "🏡 Аренда квартиры",
                    "🛠️ Ремонт и мебель",
                    "🧴 Бытовые товары"
                ],
                "💡 Коммуналка": [
                    "💧 Вода",
                    "⚡ Электричество",
                    "🔥 Отопление / Газ",
                    "🌐 Интернет и ТВ"
                ],
                "📱 Связь": [
                    "📞 Мобильная связь",
                    "💳 Пополнение счета"
                ],
                "🩺 Здоровье": [
                    "💊 Аптека (Лекарства)",
                    "🏥 Врачи и анализы",
                    "🦷 Стоматология",
                    "🏋️ Спорт и фитнес"
                ],
                "👕 Одежда": [
                    "👚 Верхняя одежда",
                    "👖 Джинсы и брюки",
                    "👟 Обувь",
                    "👜 Аксессуары"
                ],
                "☕ Кафе": [
                    "🍔 Фастфуд",
                    "🍱 Бизнес-ланчи",
                    "🍰 Кофе и десерты"
                ],
                "📦 Прочее": [
                    "🎁 Подарки",
                    "🐾 Домашние животные",
                    "🧾 Комиссии и штрафы"
                ]
            },
            "income": {
                "💼 Зарплата": [
                    "💰 Основная зарплата",
                    "💵 Аванс",
                    "🏆 Премия / Бонус"
                ],
                "🎁 Подарки": [
                    "💸 Денежные подарки",
                    "📦 Материальные подарки"
                ],
                "🪙 Прочее": [
                    "📈 Инвестиции (Дивиденды)",
                    "🏦 Проценты по вкладам",
                    "💼 Фриланс / Подработка",
                    "🔄 Возврат долга"
                ]
            }
        }
    };
    const cloneCats = () => JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));

    const State = {
        defaultCategories() { return cloneCats(); },
        // Настройки и профиль
        getSettings() { return AppStorage.get("settings", {}); },
        setSettings(s) { AppStorage.set("settings", s); },
        
        // Единый финансовый журнал (все операции: доходы, траты, переводы, долги)
        getOps() { return AppStorage.get("ops", []); },
        setOps(ops) { AppStorage.set("ops", ops); },
        
        // Кошельки (наличные, карта)
        getWallets() { return AppStorage.get("wallets", { "Наличные": 0, "Карта": 0 }); },
        setWallets(w) { AppStorage.set("wallets", w); },
        
        // Категории (трат и доходов)
        getCategories() { return AppStorage.get("categories", cloneCats()); },
        // Если вызывающий код не передал поле fixed (например, fin.html сохраняет только {expense, income}),
        // отметки «Обязательный платёж» не теряются.
        setCategories(c) {
            c = c || {};
            const old = AppStorage.get("categories", null);
            if (!Array.isArray(c.fixed) && old && Array.isArray(old.fixed) && old.fixed.length) c = Object.assign({}, c, { fixed: old.fixed });
            if (!(c.sub && typeof c.sub === "object") && old && old.sub && typeof old.sub === "object") c = Object.assign({}, c, { sub: old.sub });
            AppStorage.set("categories", c);
        },

        // Подкатегории (второй уровень): categories.sub = { expense: { "Еда": ["Продукты", "Кафе"] }, income: { … } }.
        // Операция хранит категорию в kat, а подкатегорию в pod. Глубже второго уровня вложенности нет.
        getSubCats(kind) {
            const c = AppStorage.get("categories", null) || DEFAULT_CATEGORIES, m = c && c.sub && c.sub[kind], out = {};
            if (m && typeof m === "object") Object.keys(m).forEach(k => {
                if (Array.isArray(m[k])) { const a = m[k].filter(x => typeof x === "string" && x); if (a.length) out[k] = a; }
            });
            return out;
        },
        setSubCats(kind, map) {
            const c = Object.assign({}, this.getCategories()), sub = Object.assign({}, c.sub || {});
            const clean = {};
            Object.keys(map || {}).forEach(k => { const a = Array.from(new Set((map[k] || []).filter(x => typeof x === "string" && x))); if (a.length) clean[k] = a; });
            if (Object.keys(clean).length) sub[kind] = clean; else delete sub[kind];
            if (Object.keys(sub).length) c.sub = sub; else delete c.sub;
            AppStorage.set("categories", c);
        },

        // «Обязательные платежи»: имена категорий трат (коммуналка, связь…), траты по которым не уменьшают «Можно в день»,
        // а учитываются в строке «Платежи» бюджета. Хранятся в categories.fixed = ["Коммуналка", ...].
        getFixedCats() {
            const c = AppStorage.get("categories", null);
            return c && Array.isArray(c.fixed) ? c.fixed.filter(x => typeof x === "string" && x) : [];
        },
        setFixedCats(list) {
            const c = Object.assign({}, this.getCategories());
            const uniq = Array.from(new Set((list || []).filter(x => typeof x === "string" && x)));
            if (uniq.length) c.fixed = uniq; else delete c.fixed;
            AppStorage.set("categories", c);
        },
    };

    global.State = State;
})(window);
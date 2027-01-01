// 放纵餐标记：按天存本地（云端表结构固定、无放纵餐字段，避免改表）。
// 结构：cheat_meal_days_v1 = { 'YYYY-MM-DD': 1 }，cheat_bonus_kcal = 额度数字。
// 老数据没有这些键时一律按「未标记 / 默认 600」处理，不报错。

const DAYS_KEY = 'cheat_meal_days_v1';
const BONUS_KEY = 'cheat_bonus_kcal';
const DEFAULT_CHEAT_BONUS = 600;

function storage() {
    return typeof wx !== 'undefined' && wx && wx.getStorageSync ? wx : null;
}

function readDays() {
    const wxApi = storage();
    if (!wxApi) return {};
    try {
        const raw = wxApi.getStorageSync(DAYS_KEY);
        return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    } catch (e) {
        return {};
    }
}

function isCheatDay(dateStrValue) {
    return !!readDays()[dateStrValue];
}

function toggleCheatDay(dateStrValue) {
    const days = readDays();
    if (days[dateStrValue]) {
        delete days[dateStrValue];
    } else {
        days[dateStrValue] = 1;
    }
    const wxApi = storage();
    if (wxApi) {
        try { wxApi.setStorageSync(DAYS_KEY, days); } catch (e) { /* 存不下也不阻塞页面 */ }
    }
    return !!days[dateStrValue];
}

function cheatDaySet() {
    return readDays();
}

function getCheatBonus() {
    const wxApi = storage();
    if (!wxApi) return DEFAULT_CHEAT_BONUS;
    try {
        const raw = wxApi.getStorageSync(BONUS_KEY);
        if (raw === '' || raw === null || raw === undefined) return DEFAULT_CHEAT_BONUS;
        const value = Number(raw);
        return Number.isFinite(value) && value >= 0 && value <= 3000 ? Math.round(value) : DEFAULT_CHEAT_BONUS;
    } catch (e) {
        return DEFAULT_CHEAT_BONUS;
    }
}

function setCheatBonus(value) {
    const bonus = Math.max(0, Math.min(3000, Math.round(Number(value) || 0)));
    const wxApi = storage();
    if (wxApi) {
        try { wxApi.setStorageSync(BONUS_KEY, bonus); } catch (e) { /* 同上 */ }
    }
    return bonus;
}

// 当天有效目标：放纵餐日 = 基础目标 + 放纵额度
function effectiveKcalTarget(baseTarget, dateStrValue) {
    const base = Number(baseTarget) || 0;
    return isCheatDay(dateStrValue) ? base + getCheatBonus() : base;
}

module.exports = {
    DEFAULT_CHEAT_BONUS,
    isCheatDay,
    toggleCheatDay,
    cheatDaySet,
    getCheatBonus,
    setCheatBonus,
    effectiveKcalTarget,
};

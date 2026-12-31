// 拍照多菜品分量折算：整份热量 × 我吃的占比 = 实际记入热量
const PHOTO_RATIO_PRESETS = [
    { value: 100, label: '整份' },
    { value: 75, label: '3/4' },
    { value: 50, label: '一半' },
    { value: 33, label: '1/3' },
    { value: 25, label: '1/4' },
];

function round1(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return 0;
    return Math.round(v * 10) / 10;
}

function clampRatio(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(100, Math.round(n * 10) / 10);
}

function ratioLabel(ratio) {
    const r = clampRatio(ratio);
    if (r >= 100) return '整份';
    if (Math.abs(r - 75) < 1) return '3/4';
    if (Math.abs(r - 50) < 1) return '一半';
    if (Math.abs(r - 33) < 1.5) return '1/3';
    if (Math.abs(r - 25) < 1) return '1/4';
    return r + '%';
}

function confidenceTextOf(confidence) {
    return confidence === 'high'
        ? '识别较可靠'
        : (confidence === 'medium' ? '基本可信 · 建议核对' : '仅供参考 · 请核对');
}

function decoratePhotoItem(raw, defaultBrand) {
    const kcal = Number(raw.kcal) || 0;
    const protein = Number(raw.protein) || 0;
    const fat = Number(raw.fat) || 0;
    const carbs = Number(raw.carbs) || 0;
    const ratio = clampRatio(raw.ratio === undefined || raw.ratio === '' ? 100 : raw.ratio);
    const factor = ratio / 100;
    const confidence = raw.confidence || 'low';
    return {
        name: String(raw.name || '').trim(),
        brand: String(raw.brand || defaultBrand || '拍照估算').trim() || '拍照估算',
        kcal: String(round1(kcal)),
        protein: String(round1(protein)),
        fat: String(round1(fat)),
        carbs: String(round1(carbs)),
        portionHint: String(raw.portionHint || ''),
        note: String(raw.note || ''),
        confidence: confidence,
        confidenceText: confidenceTextOf(confidence),
        ratio: String(ratio),
        ratioLabel: ratioLabel(ratio),
        sharePeople: String(raw.sharePeople || ''),
        actualKcal: Math.round(kcal * factor),
        actualProtein: round1(protein * factor),
        actualFat: round1(fat * factor),
        actualCarbs: round1(carbs * factor),
    };
}

function sumPhotoItems(items) {
    const list = Array.isArray(items) ? items : [];
    return {
        actualKcal: list.reduce(function (a, it) { return a + (Number(it.actualKcal) || 0); }, 0),
        actualProtein: round1(list.reduce(function (a, it) { return a + (Number(it.actualProtein) || 0); }, 0)),
        actualFat: round1(list.reduce(function (a, it) { return a + (Number(it.actualFat) || 0); }, 0)),
        actualCarbs: round1(list.reduce(function (a, it) { return a + (Number(it.actualCarbs) || 0); }, 0)),
        fullKcal: list.reduce(function (a, it) { return a + (Number(it.kcal) || 0); }, 0),
    };
}

function photoItemNote(item) {
    const parts = ['AI 估算'];
    if (item.portionHint) parts.push(item.portionHint);
    if (item.ratioLabel !== '整份') {
        parts.push('整份 ' + Math.round(Number(item.kcal) || 0) + ' kcal × 我吃 ' + item.ratioLabel);
    }
    if (item.note) parts.push(item.note);
    return parts.join(' · ');
}

// 把 AI 返回结果转成带分量占比的展示项；自动按「共几人份」给出建议占比
function itemsFromEstimate(photo, defaultBrand) {
    const raw = (photo && Array.isArray(photo.items) ? photo.items : []).map(function (it) {
        const hint = String(it.portionHint || '');
        const peopleMatch = hint.match(/(\d+)\s*人份/);
        let suggested = 100;
        if (peopleMatch) {
            const people = Number(peopleMatch[1]);
            if (people >= 2 && people <= 12) suggested = Math.round(10000 / people) / 100;
        }
        return decoratePhotoItem(Object.assign({}, it, { ratio: suggested, brand: it.brand || defaultBrand }), defaultBrand);
    });
    return {
        items: raw,
        confidence: (photo && photo.confidence) || 'medium',
        confidenceText: confidenceTextOf((photo && photo.confidence) || 'medium'),
        note: (photo && photo.note) || '',
        summary: sumPhotoItems(raw),
    };
}

module.exports = {
    PHOTO_RATIO_PRESETS,
    clampRatio,
    ratioLabel,
    decoratePhotoItem,
    sumPhotoItems,
    photoItemNote,
    itemsFromEstimate,
};

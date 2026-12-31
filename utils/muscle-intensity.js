// 训练强度 → 3D 奶龙肌肉充血色阶（浅红 / 正红 / 深红）
// 综合器械针对性、总容量(kg×次数)、组数、相对重量与有氧消耗

const { MUSCLES, muscleOverlay, findEquipment } = require('./equipment');

const LEVEL_LABELS = {
    0: '未刺激',
    1: '浅红 · 轻度',
    2: '正红 · 中等',
    3: '深红 · 高负荷',
};

function clamp(v, min, max) {
    if (!Number.isFinite(v)) return min;
    return Math.max(min, Math.min(max, v));
}

function calcMuscleIntensity(input) {
    const opts = input || {};
    const strength = opts.strength || [];
    const cardio = opts.cardio || [];
    const durationMin = Number(opts.durationMin) || 0;
    const weightKg = Number(opts.weightKg) || 80;
    const scores = {};
    const hits = {};

    function add(key, value) {
        if (!key) return;
        scores[key] = (scores[key] || 0) + value;
        hits[key] = (hits[key] || 0) + 1;
    }

    // 力量训练：主肌群权重最高，协同肌群按动作顺序递减
    strength.forEach(function (ex) {
        const eq = findEquipment(ex.name);
        const muscles = (ex.muscles && ex.muscles.length > 0) ? ex.muscles : (eq ? eq.muscles : []);
        if (!muscles.length) return;
        let volume = 0;
        let sets = 0;
        let maxKg = 0;
        (ex.sets || []).forEach(function (s) {
            const kg = Number(s.kg) || 0;
            const reps = Number(s.reps) || 0;
            volume += kg * reps;
            sets++;
            if (kg > maxKg) maxKg = kg;
        });
        if (sets === 0) return;
        // 徒手动作没有外部负重，按组数折算有效训练量
        const volFactor = volume > 0
            ? clamp(volume / 1400, 0, 1.5)
            : clamp(sets / 4, 0, 1.0);
        const setFactor = clamp(sets / 4, 0, 1.35);
        const relLoad = volume > 0
            ? clamp(maxKg / Math.max(1, weightKg * 0.75), 0, 1.4)
            : 0.25;
        const base = 0.42 * volFactor + 0.30 * setFactor + 0.28 * relLoad;
        muscles.forEach(function (key, idx) {
            const specificity = idx === 0 ? 1.0 : (idx === 1 ? 0.68 : 0.52);
            add(key, base * specificity);
        });
    });

    // 有氧 / 功能训练：按 MET × 时长给下肢、核心等部位带来循环充血
    cardio.forEach(function (item) {
        const eq = findEquipment(item.name);
        const muscles = (item.muscles && item.muscles.length > 0) ? item.muscles : (eq ? eq.muscles : []);
        const met = Number(item.met) || (eq ? Number(eq.met) : 0) || 0;
        const metFactor = clamp((met - 2.5) / 7, 0, 1.3);
        const timeFactor = clamp(durationMin / 30, 0, 1.5);
        let targets = muscles;
        if (!targets.length) {
            targets = met >= 6 ? ['quads', 'calves', 'glutes', 'core'] : ['quads', 'calves'];
        }
        const per = 0.55 * metFactor * timeFactor;
        targets.forEach(function (key, idx) {
            add(key, per * (idx < 2 ? 0.75 : 0.45));
        });
    });

    // 同一肌群被多个动作重合刺激：叠加加成，越练越红
    Object.keys(scores).forEach(function (key) {
        const extra = Math.max(0, (hits[key] || 1) - 1);
        scores[key] = scores[key] * (1 + 0.16 * extra);
    });

    const levelOf = function (score) {
        if (score < 0.16) return 0;
        if (score < 0.58) return 1;
        if (score < 1.12) return 2;
        return 3;
    };

    const levels = {};
    const overlays = [];
    const legend = [];
    MUSCLES.forEach(function (m) {
        const score = scores[m.key] || 0;
        const level = levelOf(score);
        levels[m.key] = level;
        if (level > 0) {
            overlays.push(muscleOverlay(m.key, level));
            legend.push({
                key: m.key,
                label: m.label,
                level: level,
                levelLabel: LEVEL_LABELS[level],
                score: Math.round(score * 100) / 100,
            });
        }
    });
    legend.sort(function (a, b) { return b.level - a.level || b.score - a.score; });

    return {
        levels: levels,
        overlays: overlays,
        legend: legend,
        maxLevel: legend.length > 0 ? legend[0].level : 0,
    };
}

module.exports = { calcMuscleIntensity, LEVEL_LABELS };

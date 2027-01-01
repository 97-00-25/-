const { cloud } = require('./cloud');
const { resolveVisionModels, runVision, describeError, isModelFallbackError } = require('./estimate');
const { EQUIPMENT, muscleLabels } = require('./equipment');

const SYSTEM_PROMPT = '你是健身房器械识别助手。根据照片判断画面中的健身器械或训练站位，并给出中文规范名称与可能别名。'
    + '重点关注结构特征：挂片/插片、斜靠垫角度、双滑轮龙门架、固定轨道、配重片、把手与座椅形态、屏幕与脚踏。'
    + '只输出一个 JSON 对象，不要输出解释文字或 Markdown。';

const GYM_BRANDS = ['precor', '必确', 'glutebuilder', 'vitality', 'matrix', '乔山', '瑞利达', 'afterwork', 'life fitness', 'technogym'];

function parseJson(text) {
    let raw = String(text || '').trim();
    raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start === -1 || end <= start) return null;
    try {
        return JSON.parse(raw.slice(start, end + 1));
    } catch (e) {
        return null;
    }
}

function norm(text) {
    return String(text || '').toLowerCase().replace(/[\s/·（）()\-—_、,，.。]/g, '');
}

function tokens(text) {
    const zh = String(text || '').match(/[\u4e00-\u9fa5]{2,}/g) || [];
    const en = String(text || '').match(/[a-z]{3,}/gi) || [];
    return zh.concat(en).map(function (s) { return s.toLowerCase(); });
}

function bigrams(text) {
    const s = norm(text);
    const out = [];
    for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
    return out;
}

function scoreItem(item, query, brand, categoryHint, isGymPhoto) {
    const nameNorm = norm(item.name);
    const hay = norm(item.name + ' ' + item.aliases + ' ' + item.category + ' ' + item.gym);
    const q = norm(query);
    let score = 0;
    const reasons = [];

    if (q && q === nameNorm) {
        score += 100;
        reasons.push('名称完全一致');
    } else if (q && q.length >= 3 && hay.indexOf(q) >= 0) {
        score += 70;
        reasons.push('命中名称/别名');
    } else if (q && nameNorm.length >= 3 && nameNorm.indexOf(q) >= 0) {
        score += 55;
        reasons.push('名称包含描述');
    }

    const words = tokens(query);
    words.forEach(function (word) {
        const w = norm(word);
        if (w.length < 2) return;
        if (nameNorm.indexOf(w) >= 0) {
            score += 18;
            reasons.push('名称含「' + word + '」');
        } else if (norm(item.aliases).indexOf(w) >= 0) {
            score += 12;
            reasons.push('别名含「' + word + '」');
        } else {
            const grams = bigrams(word);
            let hit = 0;
            grams.forEach(function (g) { if (hay.indexOf(g) >= 0) hit++; });
            if (grams.length > 0 && hit / grams.length >= 0.5) {
                score += Math.round(8 * hit / grams.length);
            }
        }
    });

    const b = String(brand || '').toLowerCase();
    if (b && GYM_BRANDS.some(function (key) { return b.indexOf(key) >= 0; })) {
        if (item.gym || norm(item.aliases).indexOf(norm(brand)) >= 0 || hay.indexOf(norm(b)) >= 0) {
            score += 10;
            reasons.push('品牌/门店器械匹配');
        }
    }
    if (categoryHint) {
        const cat = String(categoryHint);
        if (/有氧|卡丁|跑步|单车|椭圆|爬楼|划船/.test(cat) && item.category === '有氧器械') {
            score += 8;
        } else if (/力量|插片|挂片|器械/.test(cat) && (item.category === '力量器械' || item.gym)) {
            score += 6;
        } else if (/自由|哑铃|杠铃/.test(cat) && item.category === '自由重量') {
            score += 8;
        }
    }
    if (isGymPhoto && item.gym) score += 4;

    return { score: score, reason: reasons.slice(0, 2).join(' · ') };
}

// 把 AI 描述与器械库比对，返回可点击录入的候选器械
function matchEquipment(parsed, limit) {
    if (!parsed || typeof parsed !== 'object') return [];
    const parts = [parsed.action, parsed.label, parsed.name]
        .filter(Boolean).map(function (s) { return String(s).trim(); });
    const extras = Array.isArray(parsed.alternatives) ? parsed.alternatives : [];
    extras.forEach(function (s) { if (s) parts.push(String(s).trim()); });
    const query = parts.join(' ');
    if (!query) return [];
    const brand = String(parsed.brand || '');
    const categoryHint = String(parsed.category || '');
    const isGymPhoto = GYM_BRANDS.some(function (k) { return brand.toLowerCase().indexOf(k) >= 0; })
        || /afterwork|曜练|precor|matrix|必确|乔山/.test(query.toLowerCase());

    const scored = EQUIPMENT.map(function (item) {
        const s = scoreItem(item, query, brand, categoryHint, isGymPhoto);
        return {
            id: item.id,
            name: item.name,
            category: item.category,
            met: item.met,
            strength: item.strength,
            muscleText: muscleLabels(item.muscles).join('·') || '全身',
            iconKey: item.iconKey,
            icon: item.icon,
            gym: item.gym,
            score: s.score,
            matchReason: s.reason,
        };
    }).filter(function (x) { return x.score >= 12; });

    scored.sort(function (a, b) { return b.score - a.score; });
    const max = Math.max(1, Math.min(8, Number(limit) || 5));
    const picked = [];
    const seen = {};
    scored.forEach(function (x) {
        if (seen[x.name] || picked.length >= max) return;
        seen[x.name] = true;
        picked.push(x);
    });
    return picked;
}

async function recognizeEquipmentFromBase64(base64, resolvedModel) {
    // 候选模型：首选在前，限流/网关故障时换备用模型（与食物识别一致，最多试 3 个）
    let modelCandidates = resolvedModel ? [resolvedModel] : [];
    try {
        const ids = await resolveVisionModels();
        ids.forEach(function (id) {
            if (modelCandidates.indexOf(id) === -1) modelCandidates.push(id);
        });
    } catch (err) {
        if (modelCandidates.length === 0) throw err;
    }
    modelCandidates = modelCandidates.slice(0, 3);
    const userContent = [
        {
            type: 'text',
            text: '识别图中的健身器械，给出中文规范名称、外观特征与可能的别名。'
                + '如果是配重片器械，请区分挂片(plate loaded)与插片(selectorized)；'
                + '如果能看到品牌（PRECOR 必确 / MATRIX 乔山 / 瑞利达 / Glutebuilder 等）请填写 brand。'
                + 'JSON：{"label":"器械外观名称","brand":"品牌或空","category":"有氧|力量|自由|功能","features":"外观特征","action":"最可能的训练动作/器械标准名","alternatives":["别名1","别名2"],"confidence":"high|medium|low","note":"判断依据"}',
        },
        {
            type: 'image_url',
            image_url: {
                url: 'data:image/jpeg;base64,' + base64,
                // auto 已够看清器械结构，比 high 省额度、少触发 429
                detail: 'auto',
            },
        },
    ];
    let parsed = null;
    let lastErr = null;
    for (let i = 0; i < modelCandidates.length; i++) {
        try {
            const text = await runVision(modelCandidates[i], userContent, SYSTEM_PROMPT);
            parsed = parseJson(text);
            if (parsed) break;
            lastErr = new Error('未能识别图片中的器械，请换一张更清晰、能看清整体结构的照片');
        } catch (err) {
            lastErr = err;
            if (!isModelFallbackError(err)) throw err;
        }
        if (i < modelCandidates.length - 1) {
            // 限流时稍等再换模型，避免连环触发 429
            await new Promise(function (resolve) { setTimeout(resolve, 1200); });
        }
    }
    if (!parsed) throw lastErr;
    const candidates = matchEquipment(parsed, 5);
    return {
        label: String(parsed.label || parsed.action || '').slice(0, 60),
        brand: String(parsed.brand || '').slice(0, 30),
        features: String(parsed.features || '').slice(0, 80),
        confidence: parsed.confidence === 'high' || parsed.confidence === 'medium' ? parsed.confidence : 'low',
        note: String(parsed.note || '').slice(0, 120),
        candidates: candidates,
        source: 'ai',
    };
}

module.exports = {
    recognizeEquipmentFromBase64,
    matchEquipment,
    scoreItem,
    parseJson,
    describeError,
};

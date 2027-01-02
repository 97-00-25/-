const { cloud } = require('./cloud');
const { resolveVisionModels, runVision, describeError, isModelFallbackError } = require('./estimate');
const { EQUIPMENT, muscleLabels } = require('./equipment');

const SYSTEM_PROMPT = '你是健身房器械识别助手。根据照片判断画面中的健身器械或训练站位，并给出中文规范名称与可能别名。'
    + '重点关注结构特征：挂片/插片、斜靠垫角度、双滑轮龙门架、固定轨道、配重片、把手与座椅形态、屏幕与脚踏。'
    + '只输出一个 JSON 对象，不要输出解释文字或 Markdown。';

const GYM_BRANDS = ['precor', '必确', 'glutebuilder', 'vitality', 'matrix', '乔山', '瑞利达', 'afterwork', 'life fitness', 'technogym'];

// 闭集选择：把器械库规范名称给模型选，避免自由发挥出库里没有的名字导致匹配不上
// 动作变式（action）不是器械外观，不进闭集，既防误选也控制 prompt 长度
const EQUIPMENT_NAMES = EQUIPMENT.filter(function (item) { return !item.action; }).map(function (item) { return item.name; }).join('、');

// 外观特征 → 器械名关键词兜底（模型只给出泛称时靠 features 补候选）
const FEATURE_RULES = [
    { re: /斜靠垫|上斜.*靠垫|靠垫.*上斜/, keys: ['上斜', '卧推'], score: 26, reason: '斜靠垫→上斜卧推类' },
    { re: /杠铃架|卧推架|架上杠铃/, keys: ['卧推架', '卧推凳'], score: 24, reason: '杠铃架→卧推架类' },
    // 夹胸机与髋外展机都有靠背+座椅+摆臂，靠把手位置区分：把手在胸部高度/双臂合拢是夹胸，
    // 挡板在大腿外侧/座椅前分腿才是髋外展；摆臂+座椅本身不指向任何一类
    { re: /夹胸|飞鸟|蝴蝶|胸部.*把手|把手.*胸|双臂.*合拢|手臂.*合拢/, keys: ['夹胸', '飞鸟'], score: 30, reason: '胸部把手/夹胸特征→夹胸类' },
    { re: /髋外展|大腿外侧.*(挡板|靠垫)|分腿挡板|双腿.*外展/, keys: ['髋外展'], score: 26, reason: '大腿挡板/分腿→髋外展类' },
    { re: /髋内收|大腿内侧.*(挡板|靠垫)|双腿.*内收/, keys: ['髋内收'], score: 26, reason: '大腿挡板→髋内收类' },
];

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
    // features/note 也参与匹配：模型给泛称时靠外观特征兜底
    const featureText = [parsed.features, parsed.note].filter(Boolean).join(' ');
    if (featureText) parts.push(featureText);
    const query = parts.join(' ');
    if (!query) return [];
    const brand = String(parsed.brand || '');
    const categoryHint = String(parsed.category || '');
    const isGymPhoto = GYM_BRANDS.some(function (k) { return brand.toLowerCase().indexOf(k) >= 0; })
        || /afterwork|曜练|precor|matrix|必确|乔山/.test(query.toLowerCase());

    const scored = EQUIPMENT.map(function (item) {
        const s = scoreItem(item, query, brand, categoryHint, isGymPhoto);
        FEATURE_RULES.forEach(function (rule) {
            if (rule.re.test(featureText) && rule.keys.some(function (k) { return item.name.indexOf(k) >= 0; })) {
                s.score += rule.score;
                if (s.reason.indexOf(rule.reason) === -1) {
                    s.reason = s.reason ? s.reason + ' · ' + rule.reason : rule.reason;
                }
            }
        });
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
    function buildContent(detail) {
        return [
            {
                type: 'text',
                text: '识别图中的健身器械。label 和 alternatives 必须从下面器械库规范名称清单里选最接近的原样名称，不要自创名称；'
                    + '实在没有接近的，label 才写外观泛称。'
                    + '如果是配重片器械，请区分挂片(plate loaded)与插片(selectorized)；'
                    + '斜靠垫+杠铃架多为上斜卧推类。'
                    + '夹胸机与髋外展机都有靠背、座椅和双侧摆臂，必须先看把手位置和摆臂高度再选名：'
                    + '夹胸机（蝴蝶机夹胸/挂片式夹胸）摆臂在身体两侧或前方、把手在胸部高度、靠背贴背、双臂向身体中间合拢；'
                    + '髋外展机靠垫/挡板在大腿外侧、座椅前方有分腿挡板、没有胸部高度的把手，靠双腿向外打开发力。'
                    + '如果能看到品牌（PRECOR 必确 / MATRIX 乔山 / 瑞利达 / Glutebuilder / Technogym 等）请填写 brand。'
                    + '器械库清单：' + EQUIPMENT_NAMES + '。'
                    + 'JSON：{"label":"清单中的规范名称","brand":"品牌或空","category":"有氧|力量|自由|功能","features":"外观特征（靠垫角度/座椅/摆臂/挂片或插片/把手形态）","action":"最可能的训练动作","alternatives":["清单中次接近的名称1","名称2"],"confidence":"high|medium|low","note":"判断依据"}',
            },
            {
                type: 'image_url',
                image_url: {
                    url: 'data:image/jpeg;base64,' + base64,
                    detail: detail,
                },
            },
        ];
    }
    async function tryModels(detail) {
        let result = null;
        let err = null;
        for (let i = 0; i < modelCandidates.length; i++) {
            try {
                const text = await runVision(modelCandidates[i], buildContent(detail), SYSTEM_PROMPT);
                result = parseJson(text);
                if (result) break;
                err = new Error('未能识别图片中的器械，请换一张更清晰、能看清整体结构的照片');
            } catch (e) {
                err = e;
                if (!isModelFallbackError(e)) throw e;
            }
            if (i < modelCandidates.length - 1) {
                // 限流时稍等再换模型，避免连环触发 429
                await new Promise(function (resolve) { setTimeout(resolve, 1200); });
            }
        }
        return { parsed: result, err: err };
    }
    // 先 auto 省额度；置信度 low 或匹配不到候选时，用 high 重试一次看清结构
    let attempt = await tryModels('auto');
    let parsed = attempt.parsed;
    let candidates = parsed ? matchEquipment(parsed, 5) : [];
    const needRetry = !parsed || parsed.confidence === 'low' || candidates.length === 0;
    if (needRetry) {
        try {
            const retry = await tryModels('high');
            if (retry.parsed) {
                const retryCandidates = matchEquipment(retry.parsed, 5);
                if (!parsed || retryCandidates.length > 0 || candidates.length === 0) {
                    parsed = retry.parsed;
                    candidates = retryCandidates;
                }
            } else if (!parsed) {
                attempt = retry;
            }
        } catch (retryErr) {
            if (!parsed) throw retryErr;
            // 已有 auto 结果时 high 重试失败（多为限流）不丢弃原结果
        }
    }
    if (!parsed) throw attempt.err;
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

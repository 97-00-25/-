// AI 日常活动热量换算：把自然语言活动（如「洗车 2 小时」）换算为「净消耗」并计入当日活动消耗
// 净消耗口径 = (MET - 1) × 体重kg × 时长(小时)，扣除已计入 BMR 的静息 1 MET，避免与基础代谢重复
const { cloud } = require('./cloud');

const PREFERRED_MODELS = ['hy4.1-flash', 'glm-5.3-flash', 'deepseek-v4.1-flash', 'auto', 'fast-model'];
const REQUEST_TIMEOUT_MS = 20000;
const DEFAULT_WEIGHT_KG = 70;

// 常见活动 MET 参考（Compendium of Physical Activities 常用值），用于离线兜底与提示词校准
const MET_TABLE = [
    { keys: ['洗车', '擦车', '洗车打蜡'], name: '洗车', met: 2.5 },
    { keys: ['拖地', '拖地板', '擦地板'], name: '拖地', met: 3.0 },
    { keys: ['扫地', '吸尘', '扫地板'], name: '扫地吸尘', met: 3.0 },
    { keys: ['擦窗', '擦玻璃', '大扫除', '打扫房间', '打扫卫生', '整理房间', '收拾屋子'], name: '打扫房间', met: 2.8 },
    { keys: ['洗碗', '刷碗', '洗盘子'], name: '洗碗', met: 2.0 },
    { keys: ['做饭', '炒菜', '备菜', '烧饭'], name: '做饭', met: 2.0 },
    { keys: ['洗衣服', '晾衣服', '叠衣服', '晒衣服'], name: '洗晒衣物', met: 2.2 },
    { keys: ['遛狗', '带狗散步', '牵狗'], name: '遛狗', met: 2.8 },
    { keys: ['快走', '健步走'], name: '快走', met: 4.3 },
    { keys: ['散步', '走路', '步行'], name: '散步', met: 2.8 },
    { keys: ['爬楼机', '登山机'], name: '爬楼机', met: 8.0 },
    { keys: ['爬楼梯', '爬楼', '走楼梯'], name: '爬楼梯', met: 8.0 },
    { keys: ['搬东西', '搬家具', '搬运', '搬砖', '搬货', '扛东西'], name: '搬运物品', met: 5.0 },
    { keys: ['园艺', '浇花', '修剪草坪', '除草', '种花'], name: '园艺劳作', met: 3.5 },
    { keys: ['购物', '逛超市', '逛街', '买菜'], name: '购物', met: 2.3 },
    { keys: ['慢跑', '跑步'], name: '跑步', met: 7.0 },
    { keys: ['骑车', '骑行', '动感单车', '自行车'], name: '骑车', met: 6.0 },
    { keys: ['游泳'], name: '游泳', met: 6.5 },
    { keys: ['跳绳'], name: '跳绳', met: 11.0 },
    { keys: ['瑜伽', '拉伸', '普拉提'], name: '瑜伽拉伸', met: 2.5 },
    { keys: ['力量训练', '撸铁', '举铁', '健身'], name: '力量训练', met: 5.0 },
    { keys: ['打球', '篮球', '羽毛球', '乒乓球', '网球', '足球'], name: '球类运动', met: 6.0 },
];

let cachedModel = null;
let modelPromise = null;

function clamp(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

function netKcal(met, minutes, weightKg) {
    const m = clamp(met, 1, 15, 1);
    const min = clamp(minutes, 0, 720, 0);
    const w = clamp(weightKg, 20, 250, DEFAULT_WEIGHT_KG);
    return Math.round(Math.max(0, m - 1) * w * min / 60);
}

function intensityLabel(met) {
    const m = Number(met) || 1;
    if (m < 1.5) return '很轻';
    if (m < 3) return '轻度';
    if (m < 6) return '中等';
    if (m < 9) return '中高强度';
    return '高强度';
}

function parseDuration(text) {
    const raw = String(text || '');
    let minutes = 0;
    let matched = false;
    if (/(?:一个|1个|一)(?:半|点五)(?:小时|钟头)/.test(raw)) {
        minutes += 90;
        matched = true;
    } else if (/半(?:个)?(?:小时|钟头)/.test(raw)) {
        minutes += 30;
        matched = true;
    }
    const hourRe = /(\d+(?:\.\d+)?)\s*(?:个)?(?:小时|钟头|h|hr|hours?)/gi;
    let m;
    while ((m = hourRe.exec(raw)) !== null) {
        minutes += Number(m[1]) * 60;
        matched = true;
    }
    const minRe = /(\d+(?:\.\d+)?)\s*(?:分钟|分|min|mins?)/gi;
    while ((m = minRe.exec(raw)) !== null) {
        minutes += Number(m[1]);
        matched = true;
    }
    return { minutes: matched ? Math.round(clamp(minutes, 1, 720, 60)) : 60, guessed: !matched };
}

function matchMetTable(text) {
    const raw = String(text || '');
    for (let i = 0; i < MET_TABLE.length; i++) {
        const item = MET_TABLE[i];
        for (let j = 0; j < item.keys.length; j++) {
            if (raw.indexOf(item.keys[j]) >= 0) return item;
        }
    }
    return null;
}

function localEstimate(text, weightKg) {
    const hit = matchMetTable(text);
    if (!hit) return null;
    const dur = parseDuration(text);
    const kcal = netKcal(hit.met, dur.minutes, weightKg);
    return {
        name: hit.name,
        minutes: dur.minutes,
        met: hit.met,
        kcal: kcal,
        intensity: intensityLabel(hit.met),
        note: '按同类活动 MET ' + hit.met + ' × 体重 ' + Math.round(weightKg) + 'kg × ' + dur.minutes + '分钟估算净消耗（已扣除基础代谢）',
        confidence: 'medium',
        source: 'local',
    };
}

function pickTextModel(models) {
    const list = Array.isArray(models) ? models : [];
    const usable = list.filter(function (m) {
        return m && m.disabled !== true && m.disabledMultimodal !== true;
    });
    if (usable.length === 0) return null;
    for (let i = 0; i < PREFERRED_MODELS.length; i++) {
        const found = usable.find(function (m) { return m.id === PREFERRED_MODELS[i]; });
        if (found) return found.id;
    }
    return usable[0].id;
}

async function resolveTextModel() {
    if (cachedModel) return cachedModel;
    if (modelPromise) return modelPromise;
    modelPromise = (async function () {
        const models = await cloud.llm.models.list();
        const id = pickTextModel(models);
        if (!id) throw new Error('当前没有可用的文本模型，请在云端控制台开启大模型');
        cachedModel = id;
        return id;
    })();
    try {
        return await modelPromise;
    } finally {
        modelPromise = null;
    }
}

function parseJson(text) {
    let raw = String(text || '').trim();
    raw = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start === -1 || end <= start) return null;
    try { return JSON.parse(raw.slice(start, end + 1)); }
    catch (e) { return null; }
}

function contentOf(part) {
    if (!part) return '';
    if (typeof part === 'string') return part;
    if (Array.isArray(part)) return part.map(contentOf).join('');
    if (typeof part === 'object') return String(part.text || part.content || '');
    return '';
}

function extractText(completion) {
    if (!completion) return '';
    if (typeof completion === 'string') return completion;
    const choice = completion.choices && completion.choices[0];
    if (!choice) return contentOf(completion.content);
    return contentOf(choice.message && choice.message.content) ||
        contentOf(choice.delta && choice.delta.content) ||
        contentOf(choice.text) ||
        contentOf(completion.content);
}

function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
        let done = false;
        const timer = setTimeout(function () {
            if (done) return;
            done = true;
            reject(new Error('AI 换算超时'));
        }, ms);
        Promise.resolve(promise).then(function (value) {
            if (done) return;
            done = true;
            clearTimeout(timer);
            resolve(value);
        }, function (err) {
            if (done) return;
            done = true;
            clearTimeout(timer);
            reject(err);
        });
    });
}

function normalize(parsed, text, weightKg) {
    if (!parsed || typeof parsed !== 'object') return null;
    const name = String(parsed.name || '').trim().slice(0, 40);
    if (!name || /^(未识别|无法识别|未知|none|null)/i.test(name)) return null;
    const dur = parseDuration(text);
    const minutes = Math.round(clamp(parsed.minutes, 1, 720, dur.minutes));
    const met = clamp(parsed.met, 1, 15, 2.5);
    const formulaKcal = netKcal(met, minutes, weightKg);
    const grossKcal = netKcal(met + 1, minutes, weightKg);
    const rawKcal = Number(parsed.kcal);
    // 模型常把「总消耗 MET×kg×h」误当净消耗：若数值接近总消耗，扣除静息部分
    const looksLikeGross = Number.isFinite(rawKcal) && grossKcal > 0
        && Math.abs(rawKcal / grossKcal - 1) <= 0.12;
    let kcal = !Number.isFinite(rawKcal) || rawKcal < 0 || looksLikeGross || rawKcal > formulaKcal * 1.5 + 30
        ? formulaKcal
        : Math.round(rawKcal);
    const note = String(parsed.note || '').trim().slice(0, 120)
        || ('按 MET ' + Math.round(met * 10) / 10 + ' 估算净消耗，已扣除基础代谢');
    const confidence = parsed.confidence === 'high' || parsed.confidence === 'medium' ? parsed.confidence : 'low';
    return {
        name: name,
        minutes: minutes,
        met: Math.round(met * 10) / 10,
        kcal: kcal,
        intensity: intensityLabel(met),
        note: note,
        confidence: confidence,
        source: 'ai',
    };
}

/**
 * 把自然语言活动换算为热量
 * @param {string} text 例如「洗车 2 小时」
 * @param {number} weightKg 体重（用于净消耗公式）
 * @returns {Promise<object>} {name, minutes, met, kcal, intensity, note, confidence, source}
 */
async function estimateActivity(text, weightKg) {
    const raw = String(text || '').trim();
    if (!raw) throw new Error('请填写活动内容和时长，例如「洗车 2 小时」');
    const weight = clamp(weightKg, 20, 250, DEFAULT_WEIGHT_KG);
    const dur = parseDuration(raw);
    const ref = matchMetTable(raw);
    const fallback = localEstimate(raw, weight);
    const refHint = ref
        ? '参考 MET：' + ref.name + '约 ' + ref.met + '。'
        : '可参考常见 MET：洗车/擦窗 2.5、打扫房间 2.8、拖地/扫地 3.0、遛狗/散步 2.8、快走 4.3、爬楼机/爬楼梯 8.0、搬运重物 5.0、园艺 3.5、购物 2.3、跑步 7.0、骑车 6.0。';

    const systemPrompt = '你是运动代谢估算助手。把用户描述的活动（含时长）换算为相对静息的「净消耗」热量。'
        + '关键口径：基础代谢 BMR 已包含静息 1 MET，因此净消耗必须用 (MET - 1) × 体重kg × 时长小时，'
        + '不能直接用 MET × 体重 × 小时（那会把静息消耗重复计算）。'
        + '只输出一个 JSON 对象，不要输出解释文字或 Markdown。';

    const userPrompt = '体重 ' + Math.round(weight) + ' kg，活动描述：「' + raw + '」。'
        + (dur.guessed ? '描述中未写明确时长，按 60 分钟估算并在 note 中说明。' : '按描述中的时长换算。')
        + refHint
        + 'JSON：{"name":"活动名称","minutes":数字,"met":数字,"kcal":数字,"confidence":"high|medium|low","note":"估算依据"}';

    let model;
    try {
        model = await resolveTextModel();
    } catch (e) {
        if (fallback) return fallback;
        throw e;
    }
    const params = {
        model: model,
        messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
        ],
        temperature: 0.1,
        stream: false,
    };

    let reply = '';
    try {
        const completion = await withTimeout(cloud.llm.chat.completions.create(params), REQUEST_TIMEOUT_MS);
        reply = extractText(completion);
    } catch (err) {
        const msg = String(err && err.message || '');
        if (msg.indexOf('stream') >= 0 || /not support|unsupported/i.test(msg)) {
            try {
                const stream = await withTimeout(
                    cloud.llm.chat.completions.create(Object.assign({}, params, { stream: true })),
                    REQUEST_TIMEOUT_MS
                );
                for await (const chunk of stream) {
                    const delta = chunk && chunk.choices && chunk.choices[0] && chunk.choices[0].delta;
                    if (delta && delta.content) reply += delta.content;
                }
            } catch (streamErr) {
                if (!fallback) throw streamErr;
                fallback.note = 'AI 暂不可用，' + fallback.note;
                return fallback;
            }
        } else if (fallback) {
            fallback.note = 'AI 暂不可用，' + fallback.note;
            return fallback;
        } else {
            throw err;
        }
    }
    const result = normalize(parseJson(reply), raw, weight);
    if (!result) {
        if (fallback) {
            fallback.note = 'AI 未返回有效结果，' + fallback.note;
            return fallback;
        }
        throw new Error('未能识别活动，请补充具体活动名和时长，例如「洗车 2 小时」');
    }
    if (dur.guessed) {
        result.note += '（未写时长，按 60 分钟估算）';
    }
    return result;
}

module.exports = {
    MET_TABLE,
    DEFAULT_WEIGHT_KG,
    netKcal,
    intensityLabel,
    parseDuration,
    matchMetTable,
    localEstimate,
    pickTextModel,
    normalize,
    estimateActivity,
};

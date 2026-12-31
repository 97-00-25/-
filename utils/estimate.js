const { cloud } = require('./cloud');

const SYSTEM_PROMPT = '你是食物与饮品营养估算助手。支持家常炒菜（一桌/一盘多个菜）、外卖、零食，以及瓶装/罐装/盒装/杯装饮料（矿泉水、电解质水、运动饮料、茶、咖啡、奶茶、果汁、碳酸饮料等）。'
    + '按图片中「整盘/整份/整瓶/整杯」的实际规格逐项估算总热量(kcal)与蛋白质/脂肪/碳水化合物(克)，不要把一桌菜合并成一道菜，也不要按一个人的份额缩小。'
    + '0糖0卡饮品（如无糖茶、无糖电解质水、矿泉水、美式咖啡）必须如实填 kcal:0 并写出具体饮品名称，不要视为识别失败。'
    + '看不清配料或营养表时按最接近的同类菜品/饮品保守估算，并在 note 中说明依据；只有画面完全不是可食用/可饮用物品时才返回空 items。'
    + '只输出一个 JSON 对象，不要输出解释文字或 Markdown。';

const DRINK_REFERENCE = '常见饮品整瓶/整杯参考（仅供同类校准，以图中实际标签为准）：'
    + '罗森电解质运动饮料500ml约120kcal(碳水28g)；外星人/元气森林0糖电解质水500ml约0kcal(赤藓糖醇不产能)；'
    + '宝矿力水特500ml约125kcal(碳水31g)；佳得乐600ml约150kcal；脉动600ml约150kcal；'
    + '东方树叶/无糖茶500ml约0kcal；矿泉水500ml约0kcal；可乐500ml约215kcal(碳水54g)；'
    + '茶π500ml约185kcal；含糖豆奶/牛奶按标签；瑞幸美式约11kcal、生椰拿铁约179kcal、拿铁约268kcal。';

const HOME_COOKING_REFERENCE = '家常菜整盘参考（一盘通常为 2–4 人份，按整盘估算，不要缩成一人份）：'
    + '清炒青菜/蒜蓉西兰花约120–160kcal；番茄炒蛋约220kcal；酸辣土豆丝约200kcal；青椒肉丝约320kcal；'
    + '鱼香肉丝约400kcal；宫保鸡丁约380kcal；麻婆豆腐约280kcal；红烧肉约550–700kcal；红烧鱼约350kcal；'
    + '可乐鸡翅约450kcal；糖醋排骨约600kcal；炒饭/炒面约550kcal；煲汤约150–300kcal；'
    + '米饭一碗约200kcal；煎蛋一个约90kcal。油量明显偏多时适当上浮，并在 note 说明。';

const PREFERRED_MODELS = ['hy4.1-flash', 'glm-5.3-flash', 'deepseek-v4.1-flash', 'auto', 'fast-model'];
const REQUEST_TIMEOUT_MS = 25000;

let cachedModel = null;
let modelPromise = null;

function num(value, fallback, max) {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return fallback;
    return Math.min(max, Math.round(n * 10) / 10);
}

function pickVisionModel(models) {
    const list = Array.isArray(models) ? models : [];
    const usable = list.filter(function (m) {
        return m && m.disabled !== true && m.supportsImages === true && m.disabledMultimodal !== true;
    });
    if (usable.length === 0) return null;
    for (let i = 0; i < PREFERRED_MODELS.length; i++) {
        const found = usable.find(function (m) { return m.id === PREFERRED_MODELS[i]; });
        if (found) return found.id;
    }
    return usable[0].id;
}

async function resolveVisionModel() {
    if (cachedModel) return cachedModel;
    if (modelPromise) return modelPromise;
    modelPromise = (async function () {
        const models = await cloud.llm.models.list();
        const id = pickVisionModel(models);
        if (!id) {
            throw new Error('当前没有可用的识图模型，请在云端控制台开启多模态模型');
        }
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
    try {
        return JSON.parse(raw.slice(start, end + 1));
    } catch (e) {
        return null;
    }
}

function normalizeItem(parsed) {
    if (!parsed || typeof parsed !== 'object') return null;
    const name = String(parsed.name || parsed.dish || '').trim();
    if (!name || /^(未识别|无法识别|未知|none|null|unidentified)/i.test(name)) return null;
    const protein = num(parsed.protein, 0, 500);
    const fat = num(parsed.fat, 0, 500);
    const carbs = num(parsed.carbs, 0, 800);
    const kcalRaw = Number(parsed.kcal);
    // 0 kcal 的饮品（矿泉水/无糖茶/0糖电解质水）是合法结果，不能当失败
    let kcal = Number.isFinite(kcalRaw) && kcalRaw >= 0 ? Math.round(Math.min(kcalRaw, 5000)) : null;
    if (kcal === null) {
        // 模型只给了三大营养素时，按 4/9/4 反推热量
        kcal = Math.round(protein * 4 + fat * 9 + carbs * 4);
    }
    const confidence = parsed.confidence === 'high' || parsed.confidence === 'medium' ? parsed.confidence : 'low';
    return {
        name: name.slice(0, 40),
        brand: String(parsed.brand || '').slice(0, 20),
        kcal: kcal,
        protein: protein,
        fat: fat,
        carbs: carbs,
        portionHint: String(parsed.portion_hint || parsed.portion || '').slice(0, 60),
        confidence: confidence,
        note: String(parsed.note || '').slice(0, 120),
    };
}

// 兼容多菜品输出与旧单品输出，统一返回 { items, note, confidence }
function normalizePhoto(parsed) {
    if (!parsed || typeof parsed !== 'object') return null;
    const rawItems = Array.isArray(parsed.items) && parsed.items.length > 0
        ? parsed.items
        : (Array.isArray(parsed.dishes) && parsed.dishes.length > 0 ? parsed.dishes : [parsed]);
    const items = [];
    rawItems.forEach(function (it) {
        const normalized = normalizeItem(it);
        if (normalized) items.push(normalized);
    });
    if (items.length === 0) return null;
    const confidence = parsed.confidence === 'high' || parsed.confidence === 'medium'
        ? parsed.confidence
        : items.every(function (it) { return it.confidence === 'high'; }) ? 'high' : 'medium';
    return {
        items: items,
        note: String(parsed.note || '').slice(0, 160),
        confidence: confidence,
    };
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
            reject(new Error('识别超时，请重试或手动输入热量'));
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

function describeError(err) {
    const code = err && err.error && err.error.code;
    const msg = err && (err.message || (err.error && err.error.message)) || '';
    if (code === 'capability_disabled') return 'AI 识图未开启，请先在云服务中启用大模型';
    if (code === 'login_required') return '请先登录后再使用拍照估算';
    if (code === 'model_not_granted') return '识图模型未授权，请重新尝试或检查云端模型授权';
    if (code && code.indexOf('quota_') === 0) return 'AI 额度已用完或请求过于频繁，请稍后再试';
    if (code && code.indexOf('request_') === 0) return '识图请求参数异常：' + msg;
    if (code && (code.indexOf('gateway_') === 0 || code.indexOf('model_') === 0)) return '识图服务暂时不可用，请重试';
    return msg || '识别失败，请重试或手动输入热量';
}

async function runVision(model, userContent) {
    const params = {
        model: model,
        messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userContent },
        ],
        temperature: 0.1,
        stream: false,
    };
    let text = '';
    // 非流式一次性返回，减少小程序端逐片处理；个别网关不支持时回退流式
    try {
        const completion = await withTimeout(
            cloud.llm.chat.completions.create(params),
            REQUEST_TIMEOUT_MS
        );
        text = extractText(completion);
    } catch (err) {
        const msg = String(err && err.message || '');
        if (msg.indexOf('stream') < 0 && !/not support|unsupported/i.test(msg)) throw err;
        const stream = await withTimeout(
            cloud.llm.chat.completions.create(Object.assign({}, params, { stream: true })),
            REQUEST_TIMEOUT_MS
        );
        for await (const chunk of stream) {
            const delta = chunk && chunk.choices && chunk.choices[0] && chunk.choices[0].delta;
            if (delta && delta.content) text += delta.content;
        }
    }
    return text;
}

async function estimateFoodPhoto(base64, brandHint, resolvedModel, dishHint) {
    const model = resolvedModel || await resolveVisionModel();
    const hint = brandHint && brandHint !== '全部' && brandHint !== '自定义'
        ? '可能来自「' + brandHint + '」，如能确认请匹配该品牌单品，否则按实际内容估算。'
        : '按实际内容估算。';
    const dishes = Number(dishHint) > 0 && Number(dishHint) <= 8
        ? '用户说明图中约有 ' + Math.round(Number(dishHint)) + ' 道菜/份食物，请逐项列出，不要合并。'
        : '请逐一识别图中所有独立菜品/食物/饮品，不要合并成一道菜。';

    const userContent = [
        {
            type: 'text',
            text: '逐项估算图中每道菜/每份食物/每瓶饮品的热量与蛋白质/脂肪/碳水化合物(克)。'
                + dishes + hint + HOME_COOKING_REFERENCE + DRINK_REFERENCE
                + '每项按整盘/整份/整瓶估算，并在 portion_hint 写明份量判断（如「整盘约3人份」「500ml整瓶」）；'
                + '0糖0卡饮品 kcal 填 0；完全不是食物或饮品时返回 {"items":[]}。'
                + 'JSON：{"items":[{"name":"菜名","kcal":数字,"protein":数字,"fat":数字,"carbs":数字,"portion_hint":"整盘约几人份","confidence":"high|medium|low","note":"估算依据"}],"note":"整张图合计说明"}',
        },
        {
            type: 'image_url',
            image_url: {
                url: 'data:image/jpeg;base64,' + base64,
                detail: 'high',
            },
        },
    ];

    const text = await runVision(model, userContent);
    const result = normalizePhoto(parseJson(text));
    if (!result) {
        throw new Error('未能从图片中识别出具体食物或饮品，可点下方常见饮品快捷选择，或换一张更清晰的照片');
    }
    return result;
}

// 旧接口兼容：返回第一项作为顶层字段，同时附带 items 数组供多菜品使用
async function estimateFromBase64(base64, brandHint, resolvedModel, dishHint) {
    const result = await estimateFoodPhoto(base64, brandHint, resolvedModel, dishHint);
    const first = result.items[0];
    return Object.assign({}, first, {
        items: result.items,
        note: result.note || first.note,
        confidence: result.confidence,
    });
}

module.exports = {
    estimateFromBase64,
    estimateFoodPhoto,
    runVision,
    describeError,
    resolveVisionModel,
    normalize: normalizeItem,
    normalizeItem,
    normalizePhoto,
    parseJson,
};

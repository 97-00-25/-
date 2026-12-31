// 单元测试：用内存云表模拟 WorkBuddy Cloud SDK，覆盖数据计算、CRUD、导出/删除与隐私授权流程。
// 不依赖真实云端与密钥。运行：node tools/test.js

const assert = require('assert');
const Module = require('module');

function createFakeCloud() {
    const tables = {};
    let seq = 1;

    function rowsOf(name) {
        if (!tables[name]) tables[name] = [];
        return tables[name];
    }

    function matches(row, filters) {
        return filters.every((filter) => {
            if (filter[0] === '>=') return String(row[filter[1]]) >= String(filter[2]);
            return row[filter[0]] === filter[1];
        });
    }

    function execute(state) {
        const rows = rowsOf(state.table);
        if (state.op === 'insert') {
            const row = Object.assign({ id: 'r' + (seq++) }, state.payload);
            rows.push(row);
            return { data: [Object.assign({}, row)], error: null };
        }
        if (state.op === 'update' || state.op === 'delete') {
            const matched = rows.filter((row) => matches(row, state.filters));
            if (state.op === 'delete') {
                matched.forEach((row) => rows.splice(rows.indexOf(row), 1));
                return { data: matched.map((row) => Object.assign({}, row)), error: null };
            }
            matched.forEach((row) => Object.assign(row, state.payload));
            return { data: matched.map((row) => Object.assign({}, row)), error: null };
        }
        let result = rows.filter((row) => matches(row, state.filters));
        if (state.order) {
            const { col, ascending } = state.order;
            result = result.slice().sort((a, b) => {
                const av = a[col] == null ? '' : a[col];
                const bv = b[col] == null ? '' : b[col];
                return av < bv ? (ascending ? -1 : 1) : (av > bv ? (ascending ? 1 : -1) : 0);
            });
        }
        return { data: result.map((row) => Object.assign({}, row)), error: null };
    }

    function makeQuery(table, op) {
        const state = { table, op, filters: [], order: null, payload: null };
        const query = {
            select() { return query; },
            eq(col, val) { state.filters.push([col, val]); return query; },
            gte(col, val) { state.filters.push(['>=', col, val]); return query; },
            order(col, opt) { state.order = { col, ascending: !opt || opt.ascending !== false }; return query; },
            insert(row) { state.op = 'insert'; state.payload = row; return query; },
            update(row) { state.op = 'update'; state.payload = row; return query; },
            delete() { state.op = 'delete'; return query; },
            then(resolve, reject) {
                return Promise.resolve().then(() => execute(state)).then(resolve, reject);
            },
        };
        return query;
    }

    return {
        database: { from: (table) => makeQuery(table, 'select') },
        auth: {
            getSession: async () => ({ data: { user: { id: 'u1' } }, error: null }),
            signInWithWechat: async () => ({ data: {}, error: null }),
        },
        tables,
    };
}

const fakeCloud = createFakeCloud();
const originalLoad = Module._load;
Module._load = function (request) {
    if (request === '@tencent-ai/workbuddy-cloud-sdk/miniprogram') {
        return { createMiniProgramWorkBuddyCloud: () => fakeCloud };
    }
    if (request === '@tencent-ai/workbuddy-analytics') {
        return { init: () => {} };
    }
    return originalLoad.apply(this, arguments);
};

global.wx = {
    env: { USER_DATA_PATH: '/tmp' },
    getAccountInfoSync: () => ({ miniProgram: { appId: 'wx80491a2be2e13522' } }),
    getPrivacySetting: (options) => options.success && options.success({ needAuthorization: false, privacyContractName: '' }),
    onNeedPrivacyAuthorization: () => {},
    offNeedPrivacyAuthorization: () => {},
    showToast: () => {},
    showModal: () => {},
    openPrivacyContract: () => {},
};

const data = require('../utils/data');
const { createTableAccess } = require('../utils/workbuddy-data-access');
const { exportAllUserData, deleteAllUserData, DATA_TABLES, totalOf } = require('../utils/privacy-data');
const { estimateDailyBurn, countSetsFromJson } = require('../utils/activity');

const passed = [];
const failed = [];

async function test(name, fn) {
    try {
        await fn();
        passed.push(name);
        console.log('  ✓ ' + name);
    } catch (error) {
        failed.push({ name, error });
        console.error('  ✗ ' + name + '：' + error.message);
    }
}

function loadPrivacyPanel() {
    let definition;
    const previous = global.Component;
    global.Component = (def) => { definition = def; };
    const file = require.resolve('../components/privacy-panel/privacy-panel.js');
    delete require.cache[file];
    require(file);
    global.Component = previous;
    return definition;
}

function makePanelInstance(definition) {
    const instance = {
        data: Object.assign({}, definition.data),
        setData(patch) { Object.assign(this.data, patch); },
        triggerEvent(name) { this.events = this.events || []; this.events.push(name); },
    };
    Object.keys(definition.methods || {}).forEach((key) => {
        instance[key] = definition.methods[key].bind(instance);
    });
    if (definition.lifetimes && definition.lifetimes.attached) definition.lifetimes.attached.call(instance);
    return instance;
}

(async function run() {
    console.log('单元测试结果');

    await test('calcProfile 计算 BMI/BMR 与热量目标', () => {
        const calc = data.calcProfile({ height_cm: 175, weight_kg: 70, age: 30, gender: 'male' });
        assert.strictEqual(calc.bmi, 22.9);
        assert.strictEqual(calc.bmr, 1649);
        assert(calc.targetKcal >= 1500);
        assert.strictEqual(data.calcProfile({ height_cm: 0, weight_kg: 70, age: 30 }), null);
    });

    await test('bmiLabelOf 分段边界', () => {
        assert.strictEqual(data.bmiLabelOf(18.4).label, '偏瘦');
        assert.strictEqual(data.bmiLabelOf(23.9).label, '正常');
        assert.strictEqual(data.bmiLabelOf(28).label, '肥胖');
        assert.strictEqual(data.bmiLabelOf(undefined).label, '未测算');
    });

    await test('dateStr / shiftDate 跨月处理', () => {
        assert.strictEqual(data.shiftDate('2026-03-01', -1), '2026-02-28');
        assert.strictEqual(data.shiftDate('2026-12-31', 1), '2027-01-01');
        assert.strictEqual(data.round1(1.26), 1.3);
        assert.strictEqual(data.mealLabel('lunch'), '午餐');
        assert.strictEqual(data.mealLabel('unknown'), '加餐');
    });

    await test('saveProfile 写入个人设置与当日体重', async () => {
        const res = await data.saveProfile({ height_cm: 175, weight_kg: 70, age: 30, gender: 'male' });
        assert(!res.error, res.error && res.error.message);
        const settings = await data.loadSettings();
        assert.strictEqual(settings.data.height_cm, 175);
        const weights = await data.listWeightsByDate(data.dateStr());
        assert(weights.data.length >= 1);
    });

    await test('createTableAccess 增删改查与非法参数拦截', async () => {
        const store = createTableAccess(fakeCloud, { table: 'custom_foods', columns: ['id', 'name', 'kcal'] });
        const created = await store.create({ name: '测试餐', kcal: 100 });
        assert(!created.error && created.data.id);
        const updated = await store.update(created.data.id, { kcal: 120 });
        assert.strictEqual(updated.data.kcal, 120);
        const listed = await store.list();
        assert(listed.data.some((row) => row.id === created.data.id));
        const removed = await store.remove(created.data.id);
        assert.strictEqual(removed.data.removed, 1);
        assert((await store.update('', { kcal: 1 })).error.code === 'INVALID_ID');
        assert((await store.create({})).error.code === 'INVALID_PAYLOAD');
    });

    await test('estimateDailyBurn 当日总消耗口径', () => {
        const empty = estimateDailyBurn([], 1600, 'male', 70, '2026-12-31', 0, 0);
        assert.strictEqual(empty.totalBurn, 1600);
        assert.strictEqual(empty.suggestedKcal, 1500); // 1600 - 450 低于男性下限 1500
        assert.strictEqual(countSetsFromJson('[{"sets":[{"w":10},{"w":10}]}]'), 2);
        const active = estimateDailyBurn(
            [{ log_date: '2026-12-31', duration_min: 30, kcal: 200, sets_json: '[{"sets":[{"w":10},{"w":10}]}]' }],
            1600, 'male', 70, '2026-12-31', 100, 60
        );
        assert.strictEqual(active.workoutKcal, 200);
        assert.strictEqual(active.activityKcal, 100);
        assert.strictEqual(active.totalBurn, 1900);
    });

    await test('exportAllUserData 覆盖 6 张表并输出合法 JSON', async () => {
        const res = await exportAllUserData();
        assert(!res.error, res.error && res.error.message);
        assert.strictEqual(DATA_TABLES.length, 6);
        const parsed = JSON.parse(res.data);
        assert.strictEqual(parsed.app, '备赛2066');
        assert.strictEqual(Object.keys(parsed.data).length, 6);
        assert.strictEqual(totalOf(parsed.counts), totalOf(res.counts));
        assert(parsed.counts.weight_logs >= 1);
    });

    await test('deleteAllUserData 清空 6 张表并校验为空', async () => {
        const before = await exportAllUserData();
        assert(totalOf(before.counts) > 0);
        const deleted = await deleteAllUserData();
        assert(!deleted.error, deleted.error && deleted.error.message);
        assert.strictEqual(deleted.data.total, totalOf(before.counts));
        const after = await exportAllUserData();
        assert.strictEqual(totalOf(after.counts), 0);
    });

    await test('privacy-panel 同意流程解除 ensureAgreed 阻塞', async () => {
        let resolveAuth = null;
        global.wx.getPrivacySetting = (options) => options.success &&
            options.success({ needAuthorization: true, privacyContractName: '《测试隐私指引》' });
        global.wx.onNeedPrivacyAuthorization = (resolve) => { resolveAuth = resolve; };
        const def = loadPrivacyPanel();
        const panel = makePanelInstance(def);
        assert.strictEqual(panel.data.hasOfficialContract, true);
        const promise = panel.ensureAgreed();
        await new Promise((resolve) => setTimeout(resolve, 0));
        assert.strictEqual(panel.data.visible, true);
        panel.onAgree();
        assert.strictEqual(await promise, true);
        assert.strictEqual(panel.data.visible, false);
        assert(resolveAuth && typeof resolveAuth === 'function');
    });

    await test('privacy-panel 拒绝流程返回 false', async () => {
        global.wx.getPrivacySetting = (options) => options.success &&
            options.success({ needAuthorization: true, privacyContractName: '《测试隐私指引》' });
        const def = loadPrivacyPanel();
        const panel = makePanelInstance(def);
        const promise = panel.ensureAgreed();
        await new Promise((resolve) => setTimeout(resolve, 0));
        panel.onDisagree();
        assert.strictEqual(await promise, false);
        assert.strictEqual(panel.data.visible, false);
        assert(panel.events.includes('disagree'));
    });

    await test('privacy-panel 已授权时无需弹窗', async () => {
        global.wx.getPrivacySetting = (options) => options.success && options.success({ needAuthorization: false });
        const def = loadPrivacyPanel();
        const panel = makePanelInstance(def);
        assert.strictEqual(await panel.ensureAgreed(), true);
        assert.strictEqual(panel.data.visible, false);
    });

    console.log(`  合计：${passed.length} 通过 / ${failed.length} 失败`);
    if (failed.length > 0) process.exit(1);
})();

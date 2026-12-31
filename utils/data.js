const { cloud } = require('./cloud');
const { createTableAccess } = require('./workbuddy-data-access');
const { BASE_FACTOR } = require('./activity');

const weightStore = createTableAccess(cloud, {
    table: 'weight_logs',
    columns: ['id', 'log_date', 'weight_kg', 'body_fat_pct', 'note', 'created_at'],
    orderBy: { column: 'log_date', ascending: false },
});

const mealStore = createTableAccess(cloud, {
    table: 'meal_logs',
    columns: ['id', 'log_date', 'meal_type', 'brand', 'food_name', 'quantity', 'kcal', 'protein_g', 'fat_g', 'carbs_g', 'note', 'created_at'],
    orderBy: { column: 'created_at', ascending: false },
});

const settingsStore = createTableAccess(cloud, {
    table: 'user_settings',
    columns: ['id', 'height_cm', 'age', 'gender', 'activity_level', 'bmi', 'bmr', 'tdee', 'daily_kcal_target', 'protein_target_g', 'target_weight_kg', 'updated_at'],
});

const customFoodStore = createTableAccess(cloud, {
    table: 'custom_foods',
    columns: ['id', 'brand', 'category', 'name', 'kcal', 'protein', 'fat', 'carbs', 'unit', 'created_at'],
    orderBy: { column: 'created_at', ascending: false },
});

const workoutStore = createTableAccess(cloud, {
    table: 'workout_logs',
    columns: ['id', 'log_date', 'duration_min', 'kcal', 'equipment', 'sets_json', 'note', 'created_at'],
    orderBy: { column: 'log_date', ascending: false },
});

const ACTIVITY_COLUMNS = ['id', 'log_date', 'name', 'minutes', 'met', 'kcal', 'note', 'source', 'created_at'];
const activityStore = createTableAccess(cloud, {
    table: 'activity_logs',
    columns: ACTIVITY_COLUMNS,
    orderBy: { column: 'created_at', ascending: false },
});

const DEFAULT_SETTINGS = {
    height_cm: null,
    age: null,
    gender: 'male',
    activity_level: 'auto', // 由健身记录动态预估，不再手选
    bmi: null,
    bmr: null,
    tdee: null,
    daily_kcal_target: 2100,
    protein_target_g: 110,
    target_weight_kg: 75,
};

// 兼容旧数据字段，页面不再提供手选活动系数
const ACTIVITY_LEVELS = [
    { key: 'auto', label: '运动预估', factor: BASE_FACTOR, desc: '按健身组数与时长预估' },
];

function bmiLabelOf(bmi) {
    const value = Number(bmi);
    if (!Number.isFinite(value)) return { label: '未测算', bmiClass: 'normal' };
    if (value < 18.5) return { label: '偏瘦', bmiClass: 'low' };
    if (value < 24) return { label: '正常', bmiClass: 'normal' };
    if (value < 28) return { label: '超重', bmiClass: 'over' };
    return { label: '肥胖', bmiClass: 'obese' };
}

function calcProfile(values) {
    const height = Number(values.height_cm);
    const weight = Number(values.weight_kg);
    const age = Number(values.age);
    if (!Number.isFinite(height) || height < 100 || height > 250) return null;
    if (!Number.isFinite(weight) || weight < 30 || weight > 300) return null;
    if (!Number.isFinite(age) || age < 14 || age > 100) return null;
    const gender = values.gender === 'female' ? 'female' : 'male';
    const heightM = height / 100;
    const bmi = round1(weight / (heightM * heightM));
    const bmiInfo = bmiLabelOf(bmi);
    const bmr = Math.round(10 * weight + 6.25 * height - 5 * age + (gender === 'male' ? 5 : -161));
    // 建档只按基础代谢计算；当日运动消耗按当天记录预估，这里仅给无运动时的保守初值
    const baselineTdee = Math.round(bmr * BASE_FACTOR);
    const floor = gender === 'male' ? 1500 : 1200;
    const targetKcal = Math.max(floor, Math.round((baselineTdee - 450) / 10) * 10);
    const proteinTarget = Math.round(weight * 1.4);
    const idealWeight = round1(Math.max(45, 22 * heightM * heightM));
    const targetWeight = round1(Math.min(weight, idealWeight));
    return {
        bmi: bmi,
        bmiLabel: bmiInfo.label,
        bmiClass: bmiInfo.bmiClass,
        bmr: bmr,
        baselineTdee: baselineTdee,
        targetKcal: targetKcal,
        proteinTarget: proteinTarget,
        targetWeight: targetWeight,
    };
}

function pad(n) {
    return n < 10 ? '0' + n : String(n);
}

function dateStr(date) {
    const d = date || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function shiftDate(baseStr, offsetDays) {
    const parts = baseStr.split('-');
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    d.setDate(d.getDate() + offsetDays);
    return dateStr(d);
}

function round1(n) {
    return Math.round(Number(n || 0) * 10) / 10;
}

function mealLabel(type) {
    const map = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' };
    return map[type] || '加餐';
}

async function restoreAuth(page) {
    // 已登录时切 tab 不再闪「正在加载」，直接保留现有内容刷新
    if (!page.data || page.data.authState !== 'signed-in') {
        page.setData({ authState: 'checking' });
    }
    const { data: session, error } = await cloud.auth.getSession();
    if (error || !session) {
        getApp().resetSession();
        page.setData({ authState: 'signed-out' });
        return null;
    }
    page.setData({ authState: 'signed-in', user: session.user || null });
    return session;
}

const MEAL_COLUMNS = ['id', 'log_date', 'meal_type', 'brand', 'food_name', 'quantity', 'kcal', 'protein_g', 'fat_g', 'carbs_g', 'note', 'created_at'];
const WEIGHT_COLUMNS = ['id', 'log_date', 'weight_kg', 'body_fat_pct', 'note', 'created_at'];

async function listMealsByDate(dateStrValue) {
    const result = await cloud.database.from('meal_logs')
        .select(MEAL_COLUMNS.join(','))
        .eq('log_date', dateStrValue)
        .order('created_at', { ascending: false });
    return { data: Array.isArray(result.data) ? result.data : [], error: result.error || null };
}

async function listMealsSince(startDate) {
    const result = await cloud.database.from('meal_logs')
        .select(MEAL_COLUMNS.join(','))
        .gte('log_date', startDate)
        .order('log_date', { ascending: false });
    return { data: Array.isArray(result.data) ? result.data : [], error: result.error || null };
}

async function listWeightsSince(startDate) {
    const result = await cloud.database.from('weight_logs')
        .select(WEIGHT_COLUMNS.join(','))
        .gte('log_date', startDate)
        .order('log_date', { ascending: false });
    return { data: Array.isArray(result.data) ? result.data : [], error: result.error || null };
}

const WORKOUT_COLUMNS = ['id', 'log_date', 'duration_min', 'kcal', 'equipment', 'sets_json', 'note', 'created_at'];

async function listWorkoutsSince(startDate) {
    const result = await cloud.database.from('workout_logs')
        .select(WORKOUT_COLUMNS.join(','))
        .gte('log_date', startDate)
        .order('log_date', { ascending: false });
    return { data: Array.isArray(result.data) ? result.data : [], error: result.error || null };
}

async function loadSettings() {
    const { data, error } = await settingsStore.list();
    if (error) return { data: null, error };
    if (data && data.length > 0) {
        return { data: Object.assign({}, DEFAULT_SETTINGS, data[0]), error: null };
    }
    return { data: Object.assign({}, DEFAULT_SETTINGS), error: null };
}

async function saveSettings(values) {
    const { data, error } = await settingsStore.list();
    if (error) return { data: null, error };
    const payload = {
        daily_kcal_target: Number(values.daily_kcal_target),
        protein_target_g: Number(values.protein_target_g),
        target_weight_kg: Number(values.target_weight_kg),
    };
    if (data && data.length > 0) {
        return settingsStore.update(data[0].id, payload);
    }
    return settingsStore.create(payload);
}

async function listWeightsByDate(dateValue) {
    const result = await cloud.database.from('weight_logs')
        .select(WEIGHT_COLUMNS.join(','))
        .eq('log_date', dateValue)
        .order('created_at', { ascending: false });
    return { data: Array.isArray(result.data) ? result.data : [], error: result.error || null };
}

async function listActivitiesByDate(dateValue) {
    const result = await cloud.database.from('activity_logs')
        .select(ACTIVITY_COLUMNS.join(','))
        .eq('log_date', dateValue)
        .order('created_at', { ascending: false });
    return { data: Array.isArray(result.data) ? result.data : [], error: result.error || null };
}

async function saveActivityLog(dateValue, activity) {
    const payload = {
        log_date: dateValue,
        name: String(activity.name || '日常活动').slice(0, 40),
        minutes: Math.max(1, Math.min(720, Math.round(Number(activity.minutes) || 60))),
        met: Math.max(1, Math.min(15, Number(activity.met) || 1)),
        kcal: Math.max(0, Math.min(3000, Math.round(Number(activity.kcal) || 0))),
        note: String(activity.note || '').slice(0, 120),
        source: activity.source || 'ai',
    };
    return activityStore.create(payload);
}

async function saveProfile(values) {
    const calc = calcProfile(values);
    if (!calc) {
        return { data: null, error: { message: '请填写有效的身高、体重和年龄' } };
    }
    const payload = {
        height_cm: Number(values.height_cm),
        age: Number(values.age),
        gender: values.gender === 'female' ? 'female' : 'male',
        activity_level: 'auto',
        bmi: calc.bmi,
        bmr: calc.bmr,
        tdee: calc.baselineTdee,
        daily_kcal_target: calc.targetKcal,
        protein_target_g: calc.proteinTarget,
        target_weight_kg: calc.targetWeight,
    };
    const { data, error } = await settingsStore.list();
    if (error) return { data: null, error };
    const saved = data && data.length > 0
        ? await settingsStore.update(data[0].id, payload)
        : await settingsStore.create(payload);
    if (saved.error) return { data: null, error: saved.error };

    const today = dateStr();
    const todayWeights = await listWeightsByDate(today);
    if (!todayWeights.error && todayWeights.data.length === 0) {
        await weightStore.create({ log_date: today, weight_kg: Number(values.weight_kg), note: '个人信息建档' });
    }
    return { data: { settings: saved.data, calc: calc }, error: null };
}

module.exports = {
    cloud,
    weightStore,
    mealStore,
    settingsStore,
    customFoodStore,
    workoutStore,
    activityStore,
    DEFAULT_SETTINGS,
    ACTIVITY_LEVELS,
    bmiLabelOf,
    calcProfile,
    dateStr,
    shiftDate,
    round1,
    mealLabel,
    restoreAuth,
    loadSettings,
    saveSettings,
    saveProfile,
    listMealsByDate,
    listMealsSince,
    listWeightsSince,
    listWeightsByDate,
    listWorkoutsSince,
    listActivitiesByDate,
    saveActivityLog,
};

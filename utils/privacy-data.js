// 用户数据导出与删除：只操作当前登录账号的 6 张云表，权限由服务端 RLS 保证。

const {
    weightStore,
    mealStore,
    settingsStore,
    customFoodStore,
    workoutStore,
    activityStore,
} = require('./data');

const DATA_TABLES = [
    { key: 'user_settings', label: '个人设置', store: settingsStore },
    { key: 'weight_logs', label: '体重记录', store: weightStore },
    { key: 'meal_logs', label: '饮食记录', store: mealStore },
    { key: 'workout_logs', label: '运动记录', store: workoutStore },
    { key: 'activity_logs', label: '日常活动', store: activityStore },
    { key: 'custom_foods', label: '自定义菜品', store: customFoodStore },
];

function messageOf(error, fallback) {
    return (error && error.message) ? error.message : fallback;
}

function totalOf(counts) {
    return Object.keys(counts || {}).reduce(function (sum, key) {
        return sum + (Number(counts[key]) || 0);
    }, 0);
}

async function exportAllUserData() {
    const sections = {};
    const counts = {};
    const errors = [];
    for (const table of DATA_TABLES) {
        const result = await table.store.list();
        if (result.error) {
            errors.push(table.label + '：' + messageOf(result.error, '读取失败'));
            counts[table.key] = 0;
            continue;
        }
        const rows = Array.isArray(result.data) ? result.data : [];
        sections[table.key] = rows;
        counts[table.key] = rows.length;
    }
    if (errors.length > 0) {
        return { data: null, counts: counts, error: { message: '导出失败（' + errors.join('；') + '）' } };
    }
    const payload = {
        app: '备赛2066',
        schema_version: 1,
        exported_at: new Date().toISOString(),
        counts: counts,
        data: sections,
    };
    return { data: JSON.stringify(payload, null, 2), counts: counts, error: null };
}

async function deleteAllUserData() {
    const counts = {};
    const errors = [];
    for (const table of DATA_TABLES) {
        const listed = await table.store.list();
        if (listed.error) {
            errors.push(table.label + '：' + messageOf(listed.error, '读取失败'));
            counts[table.key] = 0;
            continue;
        }
        const rows = Array.isArray(listed.data) ? listed.data : [];
        let removed = 0;
        for (const row of rows) {
            const result = await table.store.remove(row.id);
            if (result.error) {
                errors.push(table.label + '：' + messageOf(result.error, '删除失败'));
            } else {
                removed += 1;
            }
        }
        const check = await table.store.list();
        if (!check.error && Array.isArray(check.data) && check.data.length > 0) {
            errors.push(table.label + '：仍有 ' + check.data.length + ' 条记录未删除');
        }
        counts[table.key] = removed;
    }
    if (errors.length > 0) {
        return { data: null, counts: counts, error: { message: '删除未全部完成（' + errors.join('；') + '）' } };
    }
    return { data: { removed: counts, total: totalOf(counts) }, counts: counts, error: null };
}

module.exports = {
    DATA_TABLES,
    exportAllUserData,
    deleteAllUserData,
    totalOf,
};

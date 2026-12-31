// 当日消耗预估：取消固定日常活动量/活动系数，按当天实际记录的活动估算
// 当日总消耗 = 基础代谢 BMR + 当日训练消耗 + 当日日常活动净消耗
// 说明：BMR 仅为静息基础代谢，不含走路与家务等活动，因此日常活动按「净消耗」单独计入，不与基础代谢重复
const KCAL_PER_SET_AT_70KG = 9;     // 每组约 9 kcal（70kg 基准，含组间休息）
const KCAL_PER_MIN_AT_70KG = 4.5;   // 每分钟约 4.5 kcal（70kg 基准，低强度活动）
const BASE_FACTOR = 1.2;            // 仅用于建档时的保守初值，不参与当日消耗计算
const DEFICIT_KCAL = 450;

function countSetsFromJson(setsJson) {
    if (!setsJson) return 0;
    let parsed = setsJson;
    if (typeof setsJson === 'string') {
        try {
            parsed = JSON.parse(setsJson);
        } catch (e) {
            return 0;
        }
    }
    if (!Array.isArray(parsed)) return 0;
    let count = 0;
    parsed.forEach(function (ex) {
        if (ex && Array.isArray(ex.sets)) count += ex.sets.length;
    });
    return count;
}

/**
 * 按当天运动记录与日常活动预估当日消耗
 * @param {Array} workouts 当天 workout_logs（由调用方按 log_date=today 查询）
 * @param {number} bmr 基础代谢
 * @param {string} gender male / female
 * @param {number} weightKg 最近体重（用于按体重缩放每组/每分钟消耗）
 * @param {string} today YYYY-MM-DD
 * @param {number} activityKcal 当日日常活动净消耗（AI 换算，可选）
 * @param {number} activityMinutes 当日日常活动时长（可选）
 */
function estimateDailyBurn(workouts, bmr, gender, weightKg, today, activityKcal, activityMinutes) {
    const baseBmr = Math.max(0, Number(bmr) || 0);
    const weight = Number(weightKg) > 0 ? Number(weightKg) : 70;
    const scale = weight / 70;
    const rows = (Array.isArray(workouts) ? workouts : []).filter(function (r) {
        return r && (!today || r.log_date === today);
    });

    let totalSets = 0;
    let totalMinutes = 0;
    let recordedKcal = 0;
    let realSetRecords = 0;
    rows.forEach(function (row) {
        const minutes = Math.max(0, Number(row.duration_min || 0));
        const sets = countSetsFromJson(row.sets_json);
        totalMinutes += minutes;
        totalSets += sets > 0 ? sets : Math.round(minutes / 2);
        if (sets > 0) realSetRecords += 1;
        recordedKcal += Math.max(0, Number(row.kcal || 0));
    });

    // 力量按组数、有氧按时长，同时参考记录里的 MET×时长估算，取较高值避免低估
    const bySets = totalSets * KCAL_PER_SET_AT_70KG * scale;
    const byMinutes = totalMinutes * KCAL_PER_MIN_AT_70KG * scale;
    const workoutKcal = rows.length > 0
        ? Math.round(Math.max(bySets, byMinutes, recordedKcal))
        : 0;
    const activity = Math.max(0, Math.round(Number(activityKcal) || 0));
    const activeMin = Math.max(0, Math.round(Number(activityMinutes) || 0));
    const exerciseKcal = workoutKcal + activity;
    const totalBurn = Math.round(baseBmr + exerciseKcal);
    const floor = gender === 'female' ? 1200 : 1500;
    const suggestedKcal = baseBmr > 0
        ? Math.max(floor, Math.round((totalBurn - DEFICIT_KCAL) / 10) * 10)
        : 0;

    const parts = [];
    if (rows.length > 0) {
        const setPart = realSetRecords > 0 ? ' · ' + totalSets + ' 组' : '';
        parts.push('今日 ' + rows.length + ' 次训练 · ' + Math.round(totalMinutes) + ' 分钟' + setPart);
    }
    if (activity > 0) {
        parts.push('日常活动' + (activeMin > 0 ? ' ' + activeMin + ' 分钟' : '') + ' · ' + activity + ' kcal');
    }
    const summary = parts.length > 0
        ? parts.join(' · ')
        : '今天还没有运动记录，当前消耗仅为基础代谢';

    return {
        workoutKcal: workoutKcal,
        activityKcal: activity,
        activityMinutes: activeMin,
        exerciseKcal: exerciseKcal,
        totalBurn: totalBurn,
        suggestedKcal: suggestedKcal,
        sessionCount: rows.length,
        totalSets: totalSets,
        totalMinutes: Math.round(totalMinutes),
        summary: summary,
        hasRecords: rows.length > 0,
    };
}

module.exports = {
    BASE_FACTOR,
    countSetsFromJson,
    estimateDailyBurn,
};

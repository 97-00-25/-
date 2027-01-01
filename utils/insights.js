// 借鉴功能纯计算层：上次数据对照 / 部位恢复 / 常用食物 / 周报 / PR 与连续打卡
// 全部基于现有云表记录（workout_logs.sets_json、meal_logs、weight_logs）推导，不新增表。

const { MUSCLES, findEquipment, muscleLabels } = require('./equipment');

function parseSetsJson(raw) {
    if (!raw) return [];
    try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

function dayNumber(dateStrValue) {
    const parts = String(dateStrValue || '').split('-');
    if (parts.length !== 3) return null;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (Number.isNaN(d.getTime())) return null;
    return Math.round(d.getTime() / 86400000);
}

function shortDate(dateStrValue) {
    const parts = String(dateStrValue || '').split('-');
    if (parts.length !== 3) return String(dateStrValue || '');
    return Number(parts[1]) + '/' + Number(parts[2]);
}

function round1(n) {
    return Math.round(Number(n || 0) * 10) / 10;
}

function setsText(sets) {
    return (sets || []).map(function (s) {
        return (Number(s.kg) || 0) + 'kg×' + (Number(s.reps) || 0);
    }).join(' / ');
}

function maxKgOfSets(sets) {
    let max = 0;
    (sets || []).forEach(function (s) {
        const kg = Number(s.kg) || 0;
        if (kg > max) max = kg;
    });
    return max;
}

// 某动作最近一次（logDate 之前，排除 editingId 本身）的训练数据
function lastPerformance(workouts, exerciseName, beforeDate, excludeId) {
    let best = null;
    (workouts || []).forEach(function (row) {
        if (!row || (excludeId && row.id === excludeId)) return;
        if (beforeDate && String(row.log_date) >= beforeDate) return;
        parseSetsJson(row.sets_json).forEach(function (ex) {
            if (ex.name !== exerciseName || !ex.sets || ex.sets.length === 0) return;
            if (!best || String(row.log_date) > best.date) {
                best = {
                    date: row.log_date,
                    sets: ex.sets,
                    maxKg: maxKgOfSets(ex.sets),
                    text: '上次 ' + shortDate(row.log_date) + '：' + setsText(ex.sets),
                };
            }
        });
    });
    return best;
}

// 历史最高重量（PR 基线），排除正在编辑的那条
function personalBestKg(workouts, exerciseName, excludeId) {
    let best = 0;
    (workouts || []).forEach(function (row) {
        if (!row || (excludeId && row.id === excludeId)) return;
        parseSetsJson(row.sets_json).forEach(function (ex) {
            if (ex.name !== exerciseName) return;
            const kg = maxKgOfSets(ex.sets);
            if (kg > best) best = kg;
        });
    });
    return best;
}

// 本次保存是否刷新 PR：normalized 为 [{name, sets:[{kg,reps}]}]
function detectPrs(workouts, normalized, excludeId) {
    const prs = [];
    (normalized || []).forEach(function (ex) {
        const now = maxKgOfSets(ex.sets);
        if (now <= 0) return;
        const before = personalBestKg(workouts, ex.name, excludeId);
        if (before > 0 && now > before) {
            prs.push({ name: ex.name, beforeKg: before, nowKg: now });
        }
    });
    return prs;
}

// 部位恢复：按每个肌群最近一次被练到的日期算间隔
// 今日已练 / 昨天练过=恢复中 / 2 天前=基本恢复 / ≥3 天或从未练=已恢复（可优先安排）
function recoveryHints(workouts, today) {
    const todayNum = dayNumber(today);
    const lastByMuscle = {};
    (workouts || []).forEach(function (row) {
        if (!row || !row.log_date || String(row.log_date) > today) return;
        const keys = {};
        parseSetsJson(row.sets_json).forEach(function (ex) {
            const muscles = (ex.muscles && ex.muscles.length > 0)
                ? ex.muscles
                : ((findEquipment(ex.name) || {}).muscles || []);
            muscles.forEach(function (k) { keys[k] = true; });
        });
        // 有氧/其他运动按器械肌群计入
        String(row.equipment || '').split(',').filter(Boolean).forEach(function (name) {
            const eq = findEquipment(name);
            if (eq && !eq.strength) eq.muscles.forEach(function (k) { keys[k] = true; });
        });
        Object.keys(keys).forEach(function (k) {
            if (!lastByMuscle[k] || String(row.log_date) > lastByMuscle[k]) {
                lastByMuscle[k] = row.log_date;
            }
        });
    });
    const items = MUSCLES.map(function (m) {
        const last = lastByMuscle[m.key] || '';
        const gap = last && todayNum !== null ? todayNum - dayNumber(last) : null;
        let status;
        let statusClass;
        let detail;
        if (gap === null) {
            status = '未练过';
            statusClass = 'ready';
            detail = '还没记录过，可安排';
        } else if (gap <= 0) {
            status = '今日已练';
            statusClass = 'done';
            detail = '今天刚练，别重复轰';
        } else if (gap === 1) {
            status = '恢复中';
            statusClass = 'resting';
            detail = '昨天练的，建议再歇 1 天';
        } else if (gap === 2) {
            status = '基本恢复';
            statusClass = 'almost';
            detail = '2 天前练的，可轻中量';
        } else {
            status = '已恢复';
            statusClass = 'ready';
            detail = gap + ' 天没练了，可优先安排';
        }
        return {
            key: m.key,
            label: m.label,
            lastDate: last,
            gapDays: gap,
            status: status,
            statusClass: statusClass,
            detail: detail,
        };
    });
    const readyLabels = items.filter(function (x) { return x.statusClass === 'ready'; })
        .map(function (x) { return x.label; });
    const restingLabels = items.filter(function (x) { return x.statusClass === 'resting' || x.statusClass === 'done'; })
        .map(function (x) { return x.label; });
    let suggestion = '';
    if (readyLabels.length > 0) suggestion += '今天适合练：' + readyLabels.slice(0, 4).join('、');
    if (restingLabels.length > 0) suggestion += (suggestion ? '；' : '') + '先避开：' + restingLabels.slice(0, 4).join('、');
    return { items: items, suggestion: suggestion };
}

const BADGE_MILESTONES = [
    { days: 3, label: '三日夯' },
    { days: 7, label: '一周夯' },
    { days: 14, label: '半月夯' },
    { days: 30, label: '整月夯' },
    { days: 60, label: '双月夯' },
    { days: 100, label: '百日夯' },
];

// 连续打卡：今天还没练时从昨天往前数，不清零
function streakInfo(workouts, today) {
    const daySet = {};
    (workouts || []).forEach(function (row) {
        if (row && row.log_date) daySet[row.log_date] = true;
    });
    const nums = Object.keys(daySet).map(dayNumber).filter(function (n) { return n !== null; })
        .sort(function (a, b) { return a - b; });
    let longest = 0;
    let run = 0;
    let prev = null;
    nums.forEach(function (n) {
        run = prev !== null && n === prev + 1 ? run + 1 : 1;
        if (run > longest) longest = run;
        prev = n;
    });
    const todayNum = dayNumber(today);
    let current = 0;
    if (todayNum !== null) {
        let cursor = daySet[today] ? todayNum : todayNum - 1;
        const numSet = {};
        nums.forEach(function (n) { numSet[n] = true; });
        while (numSet[cursor]) {
            current++;
            cursor--;
        }
    }
    const badges = BADGE_MILESTONES.map(function (b) {
        return {
            days: b.days,
            label: b.label,
            earned: longest >= b.days,
            text: b.label + ' · 连夯 ' + b.days + ' 天',
        };
    });
    const nextBadge = badges.find(function (b) { return !b.earned; }) || null;
    return {
        current: current,
        longest: longest,
        totalDays: nums.length,
        trainedToday: !!daySet[today],
        badges: badges,
        nextBadge: nextBadge,
        nextBadgeGap: nextBadge ? Math.max(0, nextBadge.days - current) : 0,
    };
}

// 常用食物：近 30 天 meal_logs 按品牌+名称聚合，一键按上次的量再记一份
function frequentFoods(meals, limit) {
    const byKey = {};
    (meals || []).forEach(function (row) {
        if (!row || !row.food_name) return;
        const key = (row.brand || '') + '|' + row.food_name;
        if (!byKey[key]) {
            byKey[key] = { count: 0, last: row };
        }
        byKey[key].count++;
        if (String(row.log_date) > String(byKey[key].last.log_date)) byKey[key].last = row;
    });
    return Object.keys(byKey).map(function (key) {
        const entry = byKey[key];
        const row = entry.last;
        return {
            key: key,
            brand: row.brand || '自定义',
            food_name: row.food_name,
            count: entry.count,
            lastDate: row.log_date,
            meal_type: row.meal_type || 'snack',
            quantity: Number(row.quantity || 1),
            kcal: Number(row.kcal || 0),
            protein_g: Number(row.protein_g || 0),
            fat_g: Number(row.fat_g || 0),
            carbs_g: Number(row.carbs_g || 0),
            kcalText: String(Math.round(Number(row.kcal || 0))),
        };
    }).sort(function (a, b) {
        return b.count - a.count || String(b.lastDate).localeCompare(String(a.lastDate));
    }).slice(0, limit || 8);
}

function mealsOnDate(meals, dateStrValue) {
    return (meals || []).filter(function (row) { return row && row.log_date === dateStrValue; });
}

// 周报：近 7 天 vs 前 7 天（训练 / 摄入 / 蛋白 / 体重）
function weeklyReport(input) {
    const opts = input || {};
    const todayNum = dayNumber(opts.today);
    if (todayNum === null) return null;
    const inRange = function (dateStrValue, fromOffset, toOffset) {
        const n = dayNumber(dateStrValue);
        return n !== null && n >= todayNum + fromOffset && n <= todayNum + toOffset;
    };
    const summarize = function (fromOffset, toOffset) {
        const mealDays = {};
        let kcal = 0;
        let protein = 0;
        (opts.meals || []).forEach(function (row) {
            if (!inRange(row.log_date, fromOffset, toOffset)) return;
            mealDays[row.log_date] = true;
            kcal += Number(row.kcal || 0);
            protein += Number(row.protein_g || 0);
        });
        const mealDayCount = Object.keys(mealDays).length;
        const workoutDays = {};
        let minutes = 0;
        let volume = 0;
        (opts.workouts || []).forEach(function (row) {
            if (!inRange(row.log_date, fromOffset, toOffset)) return;
            workoutDays[row.log_date] = true;
            minutes += Number(row.duration_min || 0);
            parseSetsJson(row.sets_json).forEach(function (ex) {
                (ex.sets || []).forEach(function (s) {
                    volume += (Number(s.kg) || 0) * (Number(s.reps) || 0);
                });
            });
        });
        const weights = (opts.weights || []).filter(function (row) {
            return inRange(row.log_date, fromOffset, toOffset);
        }).sort(function (a, b) { return String(a.log_date).localeCompare(String(b.log_date)); });
        return {
            mealDays: mealDayCount,
            avgKcal: mealDayCount > 0 ? Math.round(kcal / mealDayCount) : 0,
            avgProtein: mealDayCount > 0 ? round1(protein / mealDayCount) : 0,
            workoutDays: Object.keys(workoutDays).length,
            minutes: Math.round(minutes),
            volume: Math.round(volume),
            firstWeight: weights.length > 0 ? Number(weights[0].weight_kg) : null,
            lastWeight: weights.length > 0 ? Number(weights[weights.length - 1].weight_kg) : null,
        };
    };
    const cheatDays = opts.cheatDays || {};
    const cheatBonus = Number(opts.cheatBonus || 0);
    let cheatCount = 0;
    Object.keys(cheatDays).forEach(function (d) { if (cheatDays[d] && inRange(d, -6, 0)) cheatCount++; });
    const cur = summarize(-6, 0);
    const prev = summarize(-13, -7);
    const weightDelta = cur.lastWeight !== null && prev.lastWeight !== null
        ? round1(cur.lastWeight - prev.lastWeight)
        : (cur.firstWeight !== null && cur.lastWeight !== null ? round1(cur.lastWeight - cur.firstWeight) : null);
    const kcalTarget = Number(opts.kcalTarget || 0);
    const proteinTarget = Number(opts.proteinTarget || 0);
    const lines = [];
    lines.push('训练 ' + cur.workoutDays + ' 天 · ' + cur.minutes + ' 分钟'
        + (cur.volume > 0 ? ' · 总容量 ' + cur.volume.toLocaleString() + ' kg' : '')
        + (prev.workoutDays > 0 ? '（上周 ' + prev.workoutDays + ' 天）' : ''));
    if (cur.mealDays > 0) {
        const effectiveAvgTarget = kcalTarget + (cur.mealDays > 0 ? Math.round(cheatCount * cheatBonus / cur.mealDays) : 0);
        lines.push('日均摄入 ' + cur.avgKcal + ' kcal'
            + (kcalTarget > 0 ? '，' + (cur.avgKcal <= effectiveAvgTarget ? '在目标内' : '超目标 ' + (cur.avgKcal - effectiveAvgTarget) + ' kcal') : '')
            + (prev.avgKcal > 0 ? '（上周 ' + prev.avgKcal + '）' : ''));
        lines.push('日均蛋白 ' + cur.avgProtein + ' g'
            + (proteinTarget > 0 ? (cur.avgProtein >= proteinTarget ? '，已达标' : '，还差 ' + round1(proteinTarget - cur.avgProtein) + ' g') : ''));
    } else {
        lines.push('这周还没记饮食，摄入没法算');
    }
    if (cheatCount > 0) {
        lines.push('本周放纵餐 ' + cheatCount + ' 次（爽一下），放纵日不计超标');
    }
    if (weightDelta !== null) {
        lines.push('体重 ' + (weightDelta > 0 ? '+' : '') + weightDelta + ' kg（对比上周）');
    }
    return {
        current: cur,
        cheatCount: cheatCount,
        previous: prev,
        weightDelta: weightDelta,
        weightDeltaText: weightDelta === null ? '--' : (weightDelta > 0 ? '+' : '') + weightDelta,
        lines: lines,
        headline: cur.workoutDays >= 4
            ? '这周练得够勤，保持住'
            : (cur.workoutDays >= 2 ? '这周在动，再加一天更稳' : '这周训练偏少，先夯一天再说'),
    };
}

module.exports = {
    parseSetsJson,
    setsText,
    lastPerformance,
    personalBestKg,
    detectPrs,
    recoveryHints,
    streakInfo,
    frequentFoods,
    mealsOnDate,
    weeklyReport,
    muscleLabels,
};

const {
    dateStr,
    shiftDate,
    round1,
    mealLabel,
    bmiLabelOf,
    restoreAuth,
    loadSettings,
    listMealsByDate,
    listWeightsSince,
    listWorkoutsSince,
    listActivitiesByDate,
} = require('../../utils/data');
const { estimateDailyBurn } = require('../../utils/activity');
const { setTabBarVisible } = require('../../utils/ui');
const { isCheatDay, getCheatBonus } = require('../../utils/cheat');

Page({
    data: {
        authState: 'checking',
        needProfile: false,
        bmiText: '',
        bmiLabel: '',
        bmiClass: 'normal',
        bmrText: '',
        dailyBurnText: '',
        dailyExerciseText: '',
        dailyBurnSummary: '',
        suggestedKcalText: '',
        today: '',
        todayText: '',
        weekdayText: '',
        todayMeals: [],
        mealCount: 0,
        totalKcal: 0,
        totalProtein: 0,
        totalFat: 0,
        totalCarbs: 0,
        kcalTarget: 2100,
        proteinTarget: 110,
        kcalPct: 0,
        kcalOver: false,
        kcalTip: '',
        latestWeightText: '',
        deltaText: '',
        deltaClass: '',
        targetWeightText: '',
        todayWorked: false,
        todayCheat: false,
        todayWorkoutText: '',
        todayWorkoutKcal: 0,
        todayActivityKcal: 0,
        todayActivityText: '',
    },

    onShow() {
        setTabBarVisible(this, true);
        if (this.getTabBar) {
            const bar = this.getTabBar();
            if (bar && bar.syncSelected) bar.syncSelected(0);
        }
        this.load();
    },

    async onPullDownRefresh() {
        try {
            await this.load();
        } finally {
            wx.stopPullDownRefresh();
        }
    },

    async load() {
        const session = await restoreAuth(this);
        if (!session) return;
        const today = dateStr();
        const startDate = shiftDate(today, -30);
        const [mealsResult, weightsResult, settingsResult, workoutsResult, activitiesResult] = await Promise.all([
            listMealsByDate(today),
            listWeightsSince(startDate),
            loadSettings(),
            listWorkoutsSince(today),
            listActivitiesByDate(today),
        ]);
        if (mealsResult.error || weightsResult.error || settingsResult.error || workoutsResult.error || activitiesResult.error) {
            wx.showToast({ title: '同步失败，请重试', icon: 'none' });
            return;
        }
        const meals = mealsResult.data.map(function (row) {
            const qty = Number(row.quantity || 1);
            return {
                id: row.id,
                meal_label: mealLabel(row.meal_type),
                brand: row.brand,
                food_name: row.food_name,
                qty_text: qty === 1 ? '1 份' : round1(qty) + ' 份',
                kcal_text: String(Math.round(Number(row.kcal || 0))),
            };
        });
        let totalKcal = 0;
        let totalProtein = 0;
        let totalFat = 0;
        let totalCarbs = 0;
        mealsResult.data.forEach(function (row) {
            totalKcal += Number(row.kcal || 0);
            totalProtein += Number(row.protein_g || 0);
            totalFat += Number(row.fat_g || 0);
            totalCarbs += Number(row.carbs_g || 0);
        });
        const settings = settingsResult.data;
        const bmiInfo = bmiLabelOf(settings.bmi);
        let kcalTarget = settings.daily_kcal_target;
        let kcalPct = Math.min(100, Math.round(totalKcal / kcalTarget * 100));
        let kcalOver = totalKcal > kcalTarget;
        let kcalTip = '还可以摄入 ' + Math.max(0, Math.round(kcalTarget - totalKcal)) + ' kcal';
        if (kcalOver) {
            kcalTip = '已超出目标 ' + Math.round(totalKcal - kcalTarget) + ' kcal';
        }

        const weights = weightsResult.data;
        let latestWeightText = '';
        let deltaText = '';
        let deltaClass = '';
        if (weights.length > 0) {
            const latest = weights[0];
            latestWeightText = String(round1(latest.weight_kg));
            if (weights.length > 1) {
                const delta = round1(Number(latest.weight_kg) - Number(weights[1].weight_kg));
                deltaText = (delta > 0 ? '+' : '') + delta + ' kg';
                deltaClass = delta > 0 ? 'delta-up' : (delta < 0 ? 'delta-down' : '');
            } else {
                deltaText = '首条记录';
            }
        }
        const workouts = workoutsResult.data || [];
        let todayWorkoutMin = 0;
        workouts.forEach(function (row) {
            todayWorkoutMin += Number(row.duration_min || 0);
        });
        const todayCheat = isCheatDay(today);
        const cheatBonus = getCheatBonus();
        const todayWorkoutText = todayCheat
            ? '爽一下 · 放纵餐日，目标上浮 ' + cheatBonus + ' kcal'
            : (todayWorkoutMin > 0
                ? '今日已夯 · ' + Math.round(todayWorkoutMin) + ' 分钟'
                : '今天还没运动打卡');
        const parts = today.split('-');
        const latestWeight = weights.length > 0 ? Number(weights[0].weight_kg) : null;
        const activities = activitiesResult.data || [];
        let activityKcal = 0;
        let activityMinutes = 0;
        activities.forEach(function (row) {
            activityKcal += Number(row.kcal || 0);
            activityMinutes += Number(row.minutes || 0);
        });
        activityKcal = Math.round(activityKcal);
        activityMinutes = Math.round(activityMinutes);
        const todayActivityText = activities.length > 0
            ? activities.slice(0, 2).map(function (row) { return row.name; }).join('、') + (activities.length > 2 ? ' 等' : '')
            : '';
        const burn = estimateDailyBurn(
            workoutsResult.data,
            settings.bmr,
            settings.gender,
            latestWeight,
            today,
            activityKcal,
            activityMinutes
        );
        // 可摄入目标取固定目标与建议摄入的较大值，运动多时不被固定值卡住
        kcalTarget = Math.max(Number(kcalTarget) || 0, Number(burn.suggestedKcal) || 0);
        // 放纵餐日再上浮放纵额度
        if (todayCheat) kcalTarget += cheatBonus;
        kcalPct = kcalTarget > 0 ? Math.min(100, Math.round(totalKcal / kcalTarget * 100)) : 0;
        kcalOver = totalKcal > kcalTarget;
        kcalTip = kcalOver
            ? '已超出目标 ' + Math.round(totalKcal - kcalTarget) + ' kcal'
            : '还可以摄入 ' + Math.max(0, Math.round(kcalTarget - totalKcal)) + ' kcal';
        const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        this.setData({
            needProfile: !settings.height_cm || !settings.age,
            bmiText: settings.bmi ? String(round1(settings.bmi)) : '',
            bmiLabel: bmiInfo.label,
            bmiClass: bmiInfo.bmiClass,
            bmrText: settings.bmr ? String(Math.round(settings.bmr)) : '',
            dailyBurnText: String(burn.totalBurn),
            dailyExerciseText: String(burn.exerciseKcal),
            dailyBurnSummary: burn.summary,
            suggestedKcalText: String(burn.suggestedKcal),
            today: today,
            todayText: Number(parts[1]) + ' 月 ' + Number(parts[2]) + ' 日',
            weekdayText: weekdays[d.getDay()],
            todayMeals: meals,
            mealCount: meals.length,
            totalKcal: Math.round(totalKcal),
            totalProtein: round1(totalProtein),
            totalFat: round1(totalFat),
            totalCarbs: round1(totalCarbs),
            kcalTarget: kcalTarget,
            proteinTarget: settings.protein_target_g,
            kcalPct: kcalPct,
            kcalOver: kcalOver,
            kcalTip: kcalTip,
            latestWeightText: latestWeightText,
            deltaText: deltaText,
            deltaClass: deltaClass,
            targetWeightText: String(round1(settings.target_weight_kg)),
            todayWorked: workouts.length > 0,
            todayCheat: todayCheat,
            todayWorkoutText: todayWorkoutText,
            todayWorkoutKcal: burn.workoutKcal,
            todayActivityKcal: activityKcal,
            todayActivityText: todayActivityText,
        });
    },

    async onSignedIn() {
        await getApp().ensureSession();
        await this.load();
    },

    async onProfileDone() {
        this.setData({ needProfile: false });
        await this.load();
    },

    goFood() {
        wx.switchTab({ url: '/pages/food/food' });
    },

    goWeight() {
        wx.switchTab({ url: '/pages/weight/weight' });
    },

    goWorkout() {
        wx.switchTab({ url: '/pages/workout/workout' });
    },
});

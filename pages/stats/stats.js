const {
    dateStr,
    shiftDate,
    round1,
    bmiLabelOf,
    restoreAuth,
    loadSettings,
    saveSettings,
    listMealsSince,
    listWeightsSince,
    listWorkoutsSince,
    listActivitiesByDate,
} = require('../../utils/data');
const { estimateDailyBurn } = require('../../utils/activity');
const { weeklyReport } = require('../../utils/insights');
const { setTabBarVisible } = require('../../utils/ui');
const { exportAllUserData, deleteAllUserData, totalOf } = require('../../utils/privacy-data');
const { cheatDaySet, getCheatBonus, setCheatBonus } = require('../../utils/cheat');

Page({
    data: {
        authState: 'checking',
        showProfileEdit: false,
        profileInitial: {},
        bmiText: '',
        bmiLabel: '',
        bmiClass: 'normal',
        bmrText: '',
        heightText: '',
        ageText: '',
        genderText: '',
        dailyBurnText: '',
        dailyExerciseText: '',
        dailyBurnSummary: '',
        suggestedKcal: 0,
        avgKcal: 0,
        avgProtein: 0,
        activeDays: 0,
        weightDelta: '--',
        weightDeltaClass: '',
        bars: [],
        days: [],
        kcalTarget: 2100,
        kcalTargetInput: '2100',
        proteinTargetInput: '110',
        targetWeightInput: '75',
        cheatBonusInput: '600',
        saving: false,
        exporting: false,
        deleting: false,
        weeklyHeadline: '',
        weeklyLines: [],
        weeklyWorkoutDays: 0,
        weeklyMinutes: 0,
        weeklyAvgKcal: 0,
        weeklyWeightDeltaText: '--',
    },

    onShow() {
        setTabBarVisible(this, true);
        if (this.getTabBar) {
            const bar = this.getTabBar();
            if (bar && bar.syncSelected) bar.syncSelected(4);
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
        const startDate = shiftDate(today, -6);
        const startDate14 = shiftDate(today, -13);
        const [mealsResult, weightsResult, settingsResult, workoutsResult, activitiesResult] = await Promise.all([
            listMealsSince(startDate14),
            listWeightsSince(startDate14),
            loadSettings(),
            listWorkoutsSince(startDate14),
            listActivitiesByDate(today),
        ]);
        if (mealsResult.error || weightsResult.error || settingsResult.error || workoutsResult.error || activitiesResult.error) {
            wx.showToast({ title: '同步失败，请重试', icon: 'none' });
            return;
        }
        const settings = settingsResult.data;
        const kcalTarget = settings.daily_kcal_target;
        const bmiInfo = bmiLabelOf(settings.bmi);
        const latestWeight = weightsResult.data.length > 0 ? Number(weightsResult.data[0].weight_kg) : null;
        const activities = activitiesResult.data || [];
        let activityKcal = 0;
        let activityMinutes = 0;
        activities.forEach(function (row) {
            activityKcal += Number(row.kcal || 0);
            activityMinutes += Number(row.minutes || 0);
        });
        const burn = estimateDailyBurn(
            workoutsResult.data,
            settings.bmr,
            settings.gender,
            latestWeight,
            today,
            Math.round(activityKcal),
            Math.round(activityMinutes)
        );
        const meals7 = mealsResult.data.filter(function (row) { return row.log_date >= startDate; });
        const weights7 = weightsResult.data.filter(function (row) { return row.log_date >= startDate; });
        const byDate = {};
        meals7.forEach(function (row) {
            const d = row.log_date;
            if (!byDate[d]) byDate[d] = { kcal: 0, protein: 0, count: 0 };
            byDate[d].kcal += Number(row.kcal || 0);
            byDate[d].protein += Number(row.protein_g || 0);
            byDate[d].count += 1;
        });
        const weightsByDate = {};
        weights7.forEach(function (row) {
            if (!weightsByDate[row.log_date]) weightsByDate[row.log_date] = Number(row.weight_kg);
        });

        const cheatDays = cheatDaySet();
        const cheatBonus = getCheatBonus();
        const days = [];
        let sumKcal = 0;
        let sumProtein = 0;
        let activeDays = 0;
        let maxKcal = kcalTarget;
        for (let i = 6; i >= 0; i--) {
            const d = shiftDate(today, -i);
            const entry = byDate[d] || { kcal: 0, protein: 0, count: 0 };
            const kcal = Math.round(entry.kcal);
            const protein = round1(entry.protein);
            if (entry.count > 0) activeDays += 1;
            sumKcal += kcal;
            sumProtein += protein;
            if (kcal > maxKcal) maxKcal = kcal;
            const parts = d.split('-');
            const cheat = !!cheatDays[d];
            days.push({
                key: d,
                cheat: cheat,
                dateLabel: Number(parts[1]) + '/' + Number(parts[2]),
                kcalText: String(kcal),
                proteinText: String(protein),
                weightText: weightsByDate[d] ? String(round1(weightsByDate[d])) : '',
                over: kcal > kcalTarget + (cheat ? cheatBonus : 0),
                heightPct: Math.max(4, Math.round(kcal / maxKcal * 100)),
            });
        }
        // 柱状图按时间从左到右：最左是最早一天，最右是今天
        days.forEach(function (day) {
            day.heightPct = Math.max(4, Math.round(Number(day.kcalText) / maxKcal * 100));
        });
        const bars = days;

        let weightDelta = '--';
        let weightDeltaClass = '';
        if (weights7.length >= 2) {
            const diff = round1(Number(weights7[0].weight_kg) - Number(weights7[weights7.length - 1].weight_kg));
            weightDelta = (diff > 0 ? '+' : '') + diff;
            weightDeltaClass = diff > 0 ? 'delta-up' : (diff < 0 ? 'delta-down' : '');
        } else if (weights7.length === 1) {
            weightDelta = '0.0';
        }

        const weekly = weeklyReport({
            today: today,
            meals: mealsResult.data,
            weights: weightsResult.data,
            workouts: workoutsResult.data,
            kcalTarget: kcalTarget,
            proteinTarget: settings.protein_target_g,
            cheatDays: cheatDays,
            cheatBonus: cheatBonus,
        });

        this.setData({
            weeklyHeadline: weekly ? weekly.headline : '',
            weeklyLines: weekly ? weekly.lines : [],
            weeklyWorkoutDays: weekly ? weekly.current.workoutDays : 0,
            weeklyMinutes: weekly ? weekly.current.minutes : 0,
            weeklyAvgKcal: weekly ? weekly.current.avgKcal : 0,
            weeklyWeightDeltaText: weekly ? weekly.weightDeltaText : '--',
            bmiText: settings.bmi ? String(round1(settings.bmi)) : '',
            bmiLabel: bmiInfo.label,
            bmiClass: bmiInfo.bmiClass,
            dailyBurnText: String(burn.totalBurn),
            dailyExerciseText: String(burn.exerciseKcal),
            bmrText: settings.bmr ? String(Math.round(settings.bmr)) : '',
            heightText: settings.height_cm ? String(round1(settings.height_cm)) : '',
            ageText: settings.age ? String(settings.age) : '',
            genderText: settings.gender === 'female' ? '女' : '男',
            dailyBurnSummary: burn.summary,
            suggestedKcal: burn.suggestedKcal,
            profileInitial: {
                height_cm: settings.height_cm,
                age: settings.age,
                gender: settings.gender,
                current_weight: weightsResult.data.length > 0 ? weightsResult.data[0].weight_kg : null,
            },
            avgKcal: activeDays > 0 ? Math.round(sumKcal / activeDays) : 0,
            avgProtein: activeDays > 0 ? round1(sumProtein / activeDays) : 0,
            activeDays: activeDays,
            weightDelta: weightDelta,
            weightDeltaClass: weightDeltaClass,
            bars: bars,
            days: days.slice().reverse(),
            kcalTarget: kcalTarget,
            kcalTargetInput: String(kcalTarget),
            proteinTargetInput: String(settings.protein_target_g),
            targetWeightInput: String(round1(settings.target_weight_kg)),
            cheatBonusInput: String(cheatBonus),
        });
    },

    onInput(event) {
        this.setData({ [event.currentTarget.dataset.key]: event.detail.value });
    },

    async saveTargets() {
        if (this.data.saving) return;
        const kcal = Number(this.data.kcalTargetInput);
        const protein = Number(this.data.proteinTargetInput);
        const weight = Number(this.data.targetWeightInput);
        if (!Number.isFinite(kcal) || kcal < 800 || kcal > 6000) {
            wx.showToast({ title: '热量目标应在 800–6000 kcal', icon: 'none' });
            return;
        }
        if (!Number.isFinite(protein) || protein < 20 || protein > 300) {
            wx.showToast({ title: '蛋白质目标应在 20–300 g', icon: 'none' });
            return;
        }
        if (!Number.isFinite(weight) || weight < 30 || weight > 250) {
            wx.showToast({ title: '目标体重应在 30–250 kg', icon: 'none' });
            return;
        }
        const cheatBonus = Number(this.data.cheatBonusInput);
        if (!Number.isFinite(cheatBonus) || cheatBonus < 0 || cheatBonus > 3000) {
            wx.showToast({ title: '放纵额度应在 0–3000 kcal', icon: 'none' });
            return;
        }
        setCheatBonus(cheatBonus);
        this.setData({ saving: true });
        const { error } = await saveSettings({
            daily_kcal_target: Math.round(kcal),
            protein_target_g: Math.round(protein),
            target_weight_kg: round1(weight),
        });
        this.setData({ saving: false });
        if (error) {
            wx.showToast({ title: error.message || '保存失败', icon: 'none' });
            return;
        }
        wx.showToast({ title: '目标已保存', icon: 'success' });
        await this.load();
    },

    async applySuggestedKcal() {
        const suggested = Number(this.data.suggestedKcal);
        if (!Number.isFinite(suggested) || suggested <= 0 || this.data.saving) return;
        this.setData({ saving: true, kcalTargetInput: String(suggested) });
        const { error } = await saveSettings({
            daily_kcal_target: suggested,
            protein_target_g: Number(this.data.proteinTargetInput),
            target_weight_kg: Number(this.data.targetWeightInput),
        });
        this.setData({ saving: false });
        if (error) {
            wx.showToast({ title: error.message || '保存失败', icon: 'none' });
            return;
        }
        wx.showToast({ title: '已按今日消耗设为 ' + suggested + ' kcal', icon: 'success' });
        await this.load();
    },

    onEditProfile() {
        setTabBarVisible(this, false);
        this.setData({ showProfileEdit: true });
    },

    async onProfileDone() {
        setTabBarVisible(this, true);
        this.setData({ showProfileEdit: false });
        await this.load();
    },

    onProfileCancel() {
        setTabBarVisible(this, true);
        this.setData({ showProfileEdit: false });
    },

    async onSignedIn() {
        await getApp().ensureSession();
        await this.load();
    },

    onOpenPrivacy() {
        const panel = this.selectComponent('#privacyPanel');
        if (panel) panel.openGuide();
    },

    async onExportData() {
        if (this.data.exporting || this.data.deleting) return;
        this.setData({ exporting: true });
        let result;
        try {
            result = await exportAllUserData();
        } catch (error) {
            result = { data: null, error: { message: (error && error.message) || '导出失败' } };
        }
        this.setData({ exporting: false });
        if (result.error || !result.data) {
            wx.showToast({ title: (result.error && result.error.message) || '导出失败', icon: 'none' });
            return;
        }
        const total = totalOf(result.counts);
        const fileName = 'beisai2066-data-' + dateStr() + '.json';
        const filePath = wx.env.USER_DATA_PATH + '/' + fileName;
        try {
            wx.getFileSystemManager().writeFileSync(filePath, result.data, 'utf8');
        } catch (error) {
            this.copyExportText(result.data);
            return;
        }
        wx.showModal({
            title: '导出成功',
            content: '共 ' + total + ' 条记录，已生成 ' + fileName + '。可转发保存文件，或复制 JSON 文本。',
            confirmText: '转发文件',
            cancelText: '复制文本',
            success: (res) => {
                if (res.confirm) {
                    this.shareExportFile(filePath, fileName, result.data);
                } else if (res.cancel) {
                    this.copyExportText(result.data);
                }
            },
        });
    },

    shareExportFile(filePath, fileName, text) {
        if (typeof wx.shareFileMessage !== 'function') {
            this.copyExportText(text);
            return;
        }
        wx.shareFileMessage({
            filePath: filePath,
            fileName: fileName,
            fail: () => this.copyExportText(text),
        });
    },

    copyExportText(text) {
        if (text.length > 100000) {
            wx.showToast({ title: '数据较大，请使用文件转发', icon: 'none' });
            return;
        }
        wx.setClipboardData({
            data: text,
            success: () => wx.showToast({ title: '已复制 JSON 数据', icon: 'success' }),
            fail: () => wx.showToast({ title: '复制失败，请重试', icon: 'none' }),
        });
    },

    onDeleteData() {
        if (this.data.deleting || this.data.exporting) return;
        wx.showModal({
            title: '删除全部数据',
            content: '将永久删除云端 6 张表中的所有个人记录（个人设置、体重、饮食、运动、日常活动、自定义菜品），不可恢复。建议先导出备份，确定继续？',
            confirmText: '继续',
            confirmColor: '#FF5C5C',
            success: (res) => {
                if (!res.confirm) return;
                wx.showModal({
                    title: '再次确认',
                    content: '此操作不可撤销。请输入「删除」二字确认：',
                    editable: true,
                    placeholderText: '输入 删除',
                    confirmText: '永久删除',
                    confirmColor: '#FF5C5C',
                    success: (confirm) => {
                        if (confirm.confirm && confirm.content === '删除') {
                            this.performDeleteAll();
                        } else if (confirm.confirm) {
                            wx.showToast({ title: '输入不匹配，已取消', icon: 'none' });
                        }
                    },
                });
            },
        });
    },

    async performDeleteAll() {
        this.setData({ deleting: true });
        let result;
        try {
            result = await deleteAllUserData();
        } catch (error) {
            result = { error: { message: (error && error.message) || '删除失败' } };
        }
        this.setData({ deleting: false });
        if (result.error) {
            wx.showToast({ title: result.error.message || '删除失败，请重试', icon: 'none' });
            return;
        }
        wx.showToast({ title: '已删除全部数据', icon: 'success' });
        getApp().resetSession();
        await this.load();
    },
});

const {
    MUSCLES,
    hotspotsForView,
    EQUIPMENT_CATEGORIES,
    HOT_KEYWORDS,
    EQUIPMENT,
    queryEquipment,
    buildIndex,
    findEquipment,
    iconOfName,
    musclesByNames,
    muscleLabels,
    calcWorkoutKcal,
    calcStrengthMinutes,
    calcStrengthVolume,
} = require('../../utils/equipment');
const { calcMuscleIntensity } = require('../../utils/muscle-intensity');
const { lastPerformance, detectPrs, recoveryHints, streakInfo } = require('../../utils/insights');
const { formCuesFor } = require('../../utils/form-cues');
const { estimateActivity, intensityLabel } = require('../../utils/activity-ai');
const { recognizeEquipmentFromBase64, describeError: describeEquipError } = require('../../utils/equipment-ai');
const { resolveVisionModel, isRateLimitError } = require('../../utils/estimate');
const { setTabBarVisible, debounce } = require('../../utils/ui');
const { cheatDaySet } = require('../../utils/cheat');
const {
    workoutStore,
    activityStore,
    dateStr,
    shiftDate,
    restoreAuth,
    loadSettings,
    listWeightsSince,
    listWorkoutsSince,
    listActivitiesByDate,
    saveActivityLog,
} = require('../../utils/data');

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];
const DURATION_OPTIONS = [20, 30, 45, 60, 90];
let setKeySeq = 0;

function newSet(kg, reps) {
    setKeySeq++;
    return { key: 'set_' + setKeySeq, kg: kg === undefined ? '' : kg, reps: reps === undefined ? '12' : reps };
}

function pad(n) {
    return n < 10 ? '0' + n : String(n);
}

function formatVolume(n) {
    return String(Math.round(Number(n || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function parseSetsJson(raw) {
    if (!raw) return [];
    try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

function bodyViewOf(input) {
    return calcMuscleIntensity(input);
}

function buildCalendar(year, month, workoutMap, today, selectedDate) {
    const cheatDays = cheatDaySet();
    const first = new Date(year, month - 1, 1);
    const offset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month, 0).getDate();
    const cells = [];
    for (let i = 0; i < offset; i++) {
        cells.push({ key: 'lead' + i, date: '', day: '', inMonth: false, worked: false, isToday: false, isSelected: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
        const date = year + '-' + pad(month) + '-' + pad(d);
        cells.push({
            key: date,
            date: date,
            day: d,
            inMonth: true,
            worked: !!workoutMap[date],
            cheat: !!cheatDays[date],
            workoutCount: workoutMap[date] || 0,
            isToday: date === today,
            isSelected: date === selectedDate,
        });
    }
    let tail = 0;
    while (cells.length % 7 !== 0) {
        cells.push({ key: 'tail' + tail, date: '', day: '', inMonth: false, worked: false, isToday: false, isSelected: false });
        tail++;
    }
    return cells;
}

Page({
    data: {
        authState: 'checking',
        weekdays: WEEKDAYS,
        calYear: 0,
        calMonth: 0,
        calTitle: '',
        days: [],
        today: '',
        selectedDate: '',
        selectedLabel: '',
        selectedWorkouts: [],
        monthWorkoutDays: 0,
        monthTotalMin: 0,
        monthTotalKcal: 0,
        bodyOverlays: [],
        bodyLegend: [],
        bodyMaxLevel: 0,
        bodyView: 'front',
        muscleHotspots: hotspotsForView('front'),
        sheetBodyOverlays: [],
        sheetBodyLegend: [],
        sheetBodyMaxLevel: 0,
        equipmentTotal: EQUIPMENT.length,
        hotKeywords: HOT_KEYWORDS,
        indexModes: [
            { key: 'category', label: '按分类' },
            { key: 'muscle', label: '按部位' },
            { key: 'letter', label: '按字母 A-Z' },
        ],
        indexMode: 'category',
        indexKeyword: '',
        indexGroups: [],
        showIndexSheet: false,
        equipmentCategories: ['全部'].concat(EQUIPMENT_CATEGORIES),
        activeCategory: '全部',
        equipmentKeyword: '',
        activeMuscle: '',
        activeMuscleLabel: '',
        equipmentList: [],
        pickedCardio: [],
        strengthExercises: [],
        durationMin: '30',
        durationOptions: DURATION_OPTIONS,
        durationTouched: false,
        suggestedDuration: 0,
        logNote: '',
        logDate: '',
        weightKg: 80,
        kcalEstimate: 0,
        strengthVolumeText: '0',
        strengthSetCount: 0,
        showLogSheet: false,
        editingId: '',
        logSheetTitle: '记录每日运动',
        logSaveText: '保存并打卡「夯」',
        saving: false,
        todayActivities: [],
        todayActivityKcal: 0,
        showActivitySheet: false,
        activityInput: '',
        activityPresets: ['洗车 2 小时', '拖地 1 小时', '遛狗 30 分钟', '爬楼梯 20 分钟', '搬东西上楼 1 小时', '打扫房间 1 小时'],
        activityAnalyzing: false,
        activitySaving: false,
        activityResult: null,
        activityError: '',
        showEquipPhotoSheet: false,
        equipPhotoPath: '',
        equipAnalyzing: false,
        equipPhotoStage: '',
        equipPhotoError: '',
        equipPhotoResult: null,
        equipPhotoElapsedText: '',
        lastEquipPhotoAt: 0,
        equipRetryWaitSec: 0,
        recoveryItems: [],
        recoverySuggestion: '',
        streakCurrent: 0,
        streakLongest: 0,
        streakTotalDays: 0,
        streakBadges: [],
        streakNextText: '',
        restPresets: [60, 90, 120, 180],
        restSeconds: 90,
        restLeft: 0,
        restRunning: false,
        restText: '01:30',
    },

    onShow() {
        setTabBarVisible(this, true);
        if (this.getTabBar) {
            const bar = this.getTabBar();
            if (bar && bar.syncSelected) bar.syncSelected(2);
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
        const parts = today.split('-');
        const year = Number(parts[0]);
        const month = Number(parts[1]);
        const startDate = shiftDate(today, -365);
        const [workoutsResult, weightsResult, settingsResult, activitiesResult] = await Promise.all([
            listWorkoutsSince(startDate),
            listWeightsSince(shiftDate(today, -60)),
            loadSettings(),
            listActivitiesByDate(today),
        ]);
        if (workoutsResult.error) {
            wx.showToast({ title: '读取运动记录失败', icon: 'none' });
            return;
        }
        const rows = workoutsResult.data || [];
        const map = {};
        rows.forEach(function (row) {
            const d = row.log_date;
            map[d] = (map[d] || 0) + 1;
        });
        let weightKg = 80;
        if (!weightsResult.error && weightsResult.data && weightsResult.data.length > 0) {
            weightKg = Number(weightsResult.data[0].weight_kg) || 80;
        } else if (!settingsResult.error && settingsResult.data && settingsResult.data.target_weight_kg) {
            weightKg = Number(settingsResult.data.target_weight_kg) || 80;
        }
        const todayActivities = (!activitiesResult.error && activitiesResult.data ? activitiesResult.data : []).map(function (row) {
            return {
                id: row.id,
                name: row.name,
                minutes: Math.round(Number(row.minutes || 0)),
                met: Number(row.met || 1),
                kcal: Math.round(Number(row.kcal || 0)),
                source: row.source || 'ai',
                intensityLabel: intensityLabel(row.met),
            };
        });
        let todayActivityKcal = 0;
        todayActivities.forEach(function (row) { todayActivityKcal += row.kcal; });
        // 一年记录只放实例变量，不进 setData，避免大数组跨线程传输拖慢页面
        this._workoutMap = map;
        this._allWorkouts = rows;
        const recovery = recoveryHints(rows, today);
        const streak = streakInfo(rows, today);
        this.setData({
            recoveryItems: recovery.items,
            recoverySuggestion: recovery.suggestion,
            streakCurrent: streak.current,
            streakLongest: streak.longest,
            streakTotalDays: streak.totalDays,
            streakBadges: streak.badges,
            streakNextText: streak.nextBadge
                ? '再连夯 ' + streak.nextBadgeGap + ' 天解锁「' + streak.nextBadge.label + '」'
                : '徽章已全部解锁',
            today: today,
            todayActivities: todayActivities,
            todayActivityKcal: todayActivityKcal,
            calYear: year,
            calMonth: month,
            calTitle: year + ' 年 ' + month + ' 月',
            selectedDate: today,
            weightKg: weightKg,
        }, () => {
            this.refreshCalendar();
            this.refreshSelected();
            this.refreshEquipment();
            this.updateEstimate();
        });
    },

    // 给力量动作挂上次数据对照；新建时用上次第一组预填，改起来更快
    withLastPerformance(exercise, logDate, excludeId, prefill) {
        const last = lastPerformance(this._allWorkouts || [], exercise.name, logDate || this.data.today, excludeId || '');
        exercise.lastText = last ? last.text : '第一次记这个动作，填完就是你的基准';
        exercise.formCues = formCuesFor(exercise.name, exercise.muscles, exercise.category);
        if (prefill && last && last.sets.length > 0) {
            exercise.sets = [newSet(last.sets[0].kg, last.sets[0].reps)];
        }
        return exercise;
    },

    formatRest(seconds) {
        const total = Math.max(0, Math.round(seconds));
        return pad(Math.floor(total / 60)) + ':' + pad(total % 60);
    },

    startRest(seconds) {
        const total = Number(seconds) || this.data.restSeconds || 90;
        this.stopRestTimer();
        this._restEndAt = Date.now() + total * 1000;
        this.setData({ restSeconds: total, restLeft: total, restRunning: true, restText: this.formatRest(total) });
        this._restTimer = setInterval(() => {
            const left = Math.ceil((this._restEndAt - Date.now()) / 1000);
            if (left <= 0) {
                this.stopRestTimer();
                this.setData({ restLeft: 0, restRunning: false, restText: '00:00' });
                if (wx.vibrateLong) wx.vibrateLong();
                wx.showToast({ title: '休息结束，下一组', icon: 'none', duration: 2000 });
                return;
            }
            if (left !== this.data.restLeft) {
                this.setData({ restLeft: left, restText: this.formatRest(left) });
            }
        }, 250);
    },

    stopRestTimer() {
        if (this._restTimer) {
            clearInterval(this._restTimer);
            this._restTimer = null;
        }
    },

    onRestPreset(event) {
        const seconds = Number(event.currentTarget.dataset.sec);
        if (!seconds) return;
        if (this.data.restRunning) {
            this.startRest(seconds);
        } else {
            this.setData({ restSeconds: seconds, restLeft: 0, restText: this.formatRest(seconds) });
        }
    },

    onRestToggle() {
        if (this.data.restRunning) {
            const left = Math.max(0, Math.ceil((this._restEndAt - Date.now()) / 1000));
            this.stopRestTimer();
            this.setData({ restRunning: false, restLeft: left, restText: this.formatRest(left) });
        } else if (this.data.restLeft > 0) {
            this.startRest(this.data.restLeft);
        } else {
            this.startRest(this.data.restSeconds);
        }
    },

    onRestReset() {
        this.stopRestTimer();
        this.setData({ restRunning: false, restLeft: 0, restText: this.formatRest(this.data.restSeconds) });
    },

    onHide() {
        // 切走页面不杀计时，回来继续看；只在关闭记录面板/卸载时停
    },

    onUnload() {
        this.stopRestTimer();
    },

    refreshCalendar() {
        const map = this._workoutMap || {};
        const year = this.data.calYear;
        const month = this.data.calMonth;
        const days = buildCalendar(year, month, map, this.data.today, this.data.selectedDate);
        let monthWorkoutDays = 0;
        let monthTotalMin = 0;
        let monthTotalKcal = 0;
        const prefix = year + '-' + pad(month) + '-';
        (this._allWorkouts || []).forEach(function (row) {
            if (String(row.log_date).indexOf(prefix) !== 0) return;
            monthTotalMin += Number(row.duration_min || 0);
            monthTotalKcal += Number(row.kcal || 0);
        });
        days.forEach(function (cell) {
            if (cell.inMonth && cell.worked) monthWorkoutDays++;
        });
        this.setData({
            days: days,
            monthWorkoutDays: monthWorkoutDays,
            monthTotalMin: Math.round(monthTotalMin),
            monthTotalKcal: Math.round(monthTotalKcal),
        });
    },

    refreshSelected() {
        const selected = this.data.selectedDate;
        const allNames = [];
        const rows = (this._allWorkouts || []).filter(function (row) {
            return row.log_date === selected;
        }).map(function (row) {
            const names = String(row.equipment || '').split(',').filter(Boolean);
            const setsData = parseSetsJson(row.sets_json);
            const strengthNames = setsData.map(function (x) { return x.name; });
            const displayNames = names.length > 0 ? names : strengthNames;
            displayNames.forEach(function (n) { allNames.push(n); });
            const strengthLines = setsData.map(function (ex) {
                const txt = (ex.sets || []).map(function (s) {
                    return (Number(s.kg) || 0) + 'kg×' + (Number(s.reps) || 0);
                }).join(' / ');
                return ex.name + '：' + txt;
            });
            const vol = calcStrengthVolume(setsData);
            return {
                id: row.id,
                duration_min: Number(row.duration_min || 0),
                kcal: Math.round(Number(row.kcal || 0)),
                equipment_text: displayNames.length > 0 ? displayNames.join('、') : '自由训练',
                icon: iconOfName(displayNames[0] || ''),
                note: row.note || '',
                has_strength: setsData.length > 0,
                sets_text: strengthLines.join('；'),
                volume_text: vol.volume > 0 ? '总容量 ' + formatVolume(vol.volume) + ' kg · ' + vol.sets + ' 组' : '',
                sets_json: row.sets_json,
                equipment_raw: row.equipment || '',
            };
        });
        // 用当天真实的重量×次数、组数与有氧时长还原肌肉充血强度
        const strength = [];
        const cardio = [];
        const strengthNames = {};
        rows.forEach(function (r) {
            const setsData = parseSetsJson(r.sets_json);
            setsData.forEach(function (ex) {
                strengthNames[ex.name] = true;
                strength.push({ name: ex.name, sets: ex.sets || [] });
            });
        });
        const cardioNames = {};
        rows.forEach(function (r) {
            String(r.equipment_raw || '').split(',').filter(Boolean).forEach(function (n) {
                if (strengthNames[n] || cardioNames[n]) return;
                cardioNames[n] = true;
                const eq = findEquipment(n);
                cardio.push({ name: n, met: eq ? eq.met : 0, icon: iconOfName(n) });
            });
        });
        const totalMin = rows.reduce(function (a, r) { return a + Number(r.duration_min || 0); }, 0);
        const body = bodyViewOf({
            strength: strength,
            cardio: cardio,
            durationMin: totalMin,
            weightKg: this.data.weightKg,
        });
        const parts = selected.split('-');
        const label = parts.length === 3 ? Number(parts[1]) + ' 月 ' + Number(parts[2]) + ' 日' : selected;
        this.setData({
            selectedWorkouts: rows,
            selectedLabel: label,
            bodyOverlays: body.overlays,
            bodyLegend: body.legend,
            bodyMaxLevel: body.maxLevel,
        });
    },

    refreshEquipment() {
        const pickedNames = {};
        this.data.pickedCardio.forEach(function (x) { pickedNames[x.name] = true; });
        this.data.strengthExercises.forEach(function (x) { pickedNames[x.name] = true; });
        const list = queryEquipment(this.data.activeCategory, this.data.equipmentKeyword, this.data.activeMuscle).map(function (item) {
            return {
                id: item.id,
                name: item.name,
                category: item.category,
                met: item.met,
                strength: item.strength,
                muscles: item.muscles,
                muscleText: muscleLabels(item.muscles).join('·'),
                icon: item.icon,
                picked: !!pickedNames[item.name],
            };
        });
        this.setData({ equipmentList: list });
    },

    refreshSheetBody() {
        const body = bodyViewOf({
            strength: this.data.strengthExercises,
            cardio: this.data.pickedCardio,
            durationMin: Number(this.data.durationMin) || 0,
            weightKg: this.data.weightKg,
        });
        this.setData({
            sheetBodyOverlays: body.overlays,
            sheetBodyLegend: body.legend,
            sheetBodyMaxLevel: body.maxLevel,
        });
    },

    onMonthPrev() {
        let y = this.data.calYear;
        let m = this.data.calMonth - 1;
        if (m < 1) { m = 12; y--; }
        this.setData({ calYear: y, calMonth: m, calTitle: y + ' 年 ' + m + ' 月' }, () => this.refreshCalendar());
    },

    onMonthNext() {
        let y = this.data.calYear;
        let m = this.data.calMonth + 1;
        if (m > 12) { m = 1; y++; }
        this.setData({ calYear: y, calMonth: m, calTitle: y + ' 年 ' + m + ' 月' }, () => this.refreshCalendar());
    },

    onTodayTap() {
        const today = this.data.today;
        const parts = today.split('-');
        this.setData({
            calYear: Number(parts[0]),
            calMonth: Number(parts[1]),
            calTitle: Number(parts[0]) + ' 年 ' + Number(parts[1]) + ' 月',
            selectedDate: today,
        }, () => {
            this.refreshCalendar();
            this.refreshSelected();
        });
    },

    onDayTap(event) {
        const date = event.currentTarget.dataset.date;
        if (!date) return;
        this.setData({ selectedDate: date }, () => {
            this.refreshCalendar();
            this.refreshSelected();
        });
    },

    openLog() {
        this.openLogWithPreset('');
    },

    openLogWithPreset(presetName) {
        const pickedCardio = [];
        const strengthExercises = [];
        if (presetName) {
            const eq = findEquipment(presetName);
            if (eq) {
                if (eq.strength) {
                    strengthExercises.push(this.withLastPerformance({
                        name: eq.name,
                        met: eq.met,
                        muscles: eq.muscles,
                        icon: eq.icon,
                        sets: [newSet()],
                    }, this.data.selectedDate || this.data.today, '', true));
                } else {
                    pickedCardio.push({ name: eq.name, met: eq.met, icon: eq.icon });
                }
            }
        }
        this.setData({
            showIndexSheet: false,
            showLogSheet: true,
            editingId: '',
            logSheetTitle: '记录每日运动',
            logSaveText: '保存并打卡「夯」',
            logDate: this.data.selectedDate || this.data.today,
            pickedCardio: pickedCardio,
            strengthExercises: strengthExercises,
            durationMin: '30',
            durationTouched: false,
            logNote: '',
            activeCategory: '全部',
            equipmentKeyword: '',
            activeMuscle: '',
            activeMuscleLabel: '',
        }, () => {
            setTabBarVisible(this, false);
            this.refreshEquipment();
            this.refreshSheetBody();
            this.updateEstimate();
        });
    },

    openIndex() {
        setTabBarVisible(this, false);
        this.setData({ showIndexSheet: true }, () => this.refreshIndex());
    },

    closeIndex() {
        setTabBarVisible(this, true);
        this.setData({ showIndexSheet: false });
    },

    onIndexModeTap(event) {
        this.setData({ indexMode: event.currentTarget.dataset.mode }, () => this.refreshIndex());
    },

    onIndexSearch(event) {
        this.data.indexKeyword = event.detail.value;
        if (!this._debouncedIndexSearch) {
            this._debouncedIndexSearch = debounce(() => this.refreshIndex(), 250);
        }
        this._debouncedIndexSearch();
    },

    onHotKeywordTap(event) {
        const kw = event.currentTarget.dataset.keyword;
        this.setData({ indexKeyword: this.data.indexKeyword === kw ? '' : kw }, () => this.refreshIndex());
    },

    onIndexPick(event) {
        this.openLogWithPreset(event.currentTarget.dataset.name);
    },

    onHotEquipmentSearch(event) {
        const kw = event.currentTarget.dataset.keyword;
        this.setData({ equipmentKeyword: this.data.equipmentKeyword === kw ? '' : kw }, () => this.refreshEquipment());
    },

    refreshIndex() {
        const groups = buildIndex(this.data.indexMode, this.data.indexKeyword).map(function (g) {
            return {
                key: g.key,
                label: g.label,
                count: g.count,
                items: g.items.map(function (it) {
                    return {
                        id: it.id,
                        name: it.name,
                        category: it.category,
                        met: it.met,
                        strength: it.strength,
                        muscleText: it.muscleText,
                        initial: it.initial,
                        icon: it.icon,
                    };
                }),
            };
        });
        this.setData({ indexGroups: groups });
    },

    closeLog() {
        this.onRestReset();
        setTabBarVisible(this, true);
        this.setData({ showLogSheet: false, editingId: '' });
    },

    onEditWorkout(event) {
        const id = event.currentTarget.dataset.id;
        const row = (this._allWorkouts || []).find(function (x) { return x.id === id; });
        if (!row) {
            wx.showToast({ title: '未找到这条记录', icon: 'none' });
            return;
        }
        const setsData = parseSetsJson(row.sets_json);
        const setsByName = {};
        setsData.forEach(function (ex) { setsByName[ex.name] = ex.sets || []; });
        const names = String(row.equipment || '').split(',').filter(Boolean);
        setsData.forEach(function (ex) {
            if (names.indexOf(ex.name) < 0) names.push(ex.name);
        });
        const pickedCardio = [];
        const strengthExercises = [];
        names.forEach(function (name) {
            const eq = findEquipment(name);
            if (eq && eq.strength) {
                const saved = setsByName[name] || [];
                strengthExercises.push(this.withLastPerformance({
                    name: eq.name,
                    met: eq.met,
                    muscles: eq.muscles,
                    icon: eq.icon,
                    sets: saved.length > 0
                        ? saved.map(function (s) { return newSet(s.kg, s.reps); })
                        : [newSet()],
                }, row.log_date, row.id, false));
            } else {
                pickedCardio.push({ name: name, met: eq ? eq.met : 0, icon: iconOfName(name) });
            }
        });
        this.setData({
            showLogSheet: true,
            editingId: row.id,
            logSheetTitle: '修改运动记录',
            logSaveText: '保存修改',
            logDate: row.log_date || this.data.selectedDate || this.data.today,
            pickedCardio: pickedCardio,
            strengthExercises: strengthExercises,
            durationMin: String(Math.round(Number(row.duration_min || 0))),
            durationTouched: true,
            logNote: row.note || '',
            activeCategory: '全部',
            equipmentKeyword: '',
            activeMuscle: '',
            activeMuscleLabel: '',
        }, () => {
            setTabBarVisible(this, false);
            this.refreshEquipment();
            this.refreshSheetBody();
            this.updateEstimate();
        });
    },

    onLogDateInput(event) {
        this.setData({ logDate: event.detail.value });
    },

    onCategoryTap(event) {
        this.setData({ activeCategory: event.currentTarget.dataset.category }, () => this.refreshEquipment());
    },

    onEquipmentSearch(event) {
        this.data.equipmentKeyword = event.detail.value;
        if (!this._debouncedEquipSearch) {
            this._debouncedEquipSearch = debounce(() => this.refreshEquipment(), 250);
        }
        this._debouncedEquipSearch();
    },

    onBodyViewTap(event) {
        const view = event.currentTarget.dataset.view === 'back' ? 'back' : 'front';
        if (this.data.bodyView === view) return;
        this.setData({
            bodyView: view,
            muscleHotspots: hotspotsForView(view),
        });
    },

    onMuscleTap(event) {
        const key = event.currentTarget.dataset.muscle;
        const next = this.data.activeMuscle === key ? '' : key;
        const found = MUSCLES.find(function (m) { return m.key === next; });
        const label = event.currentTarget.dataset.label || (found ? found.label : '部位');
        wx.showToast({
            title: next ? '已筛选：' + label : '已取消部位筛选',
            icon: 'none',
            duration: 900,
        });
        this.setData({
            activeMuscle: next,
            activeMuscleLabel: found ? found.label : '',
        }, () => this.refreshEquipment());
    },

    onClearMuscle() {
        this.setData({ activeMuscle: '', activeMuscleLabel: '' }, () => this.refreshEquipment());
    },

    onEquipmentTap(event) {
        const index = Number(event.currentTarget.dataset.index);
        const item = this.data.equipmentList[index];
        if (!item) return;
        if (item.strength) {
            const list = this.data.strengthExercises.slice();
            const pos = list.findIndex(function (x) { return x.name === item.name; });
            if (pos >= 0) {
                list.splice(pos, 1);
            } else {
                list.push(this.withLastPerformance({
                    name: item.name,
                    met: item.met,
                    muscles: item.muscles,
                    icon: item.icon,
                    sets: [newSet()],
                }, this.data.logDate || this.data.today, this.data.editingId, true));
            }
            this.setData({ strengthExercises: list }, () => {
                this.refreshEquipment();
                this.refreshSheetBody();
                this.updateEstimate();
            });
        } else {
            const picked = this.data.pickedCardio.slice();
            const pos = picked.findIndex(function (x) { return x.name === item.name; });
            if (pos >= 0) {
                picked.splice(pos, 1);
            } else {
                picked.push({ name: item.name, met: item.met, icon: item.icon });
            }
            this.setData({ ['equipmentList[' + index + '].picked']: pos < 0, pickedCardio: picked }, () => {
                this.refreshSheetBody();
                this.updateEstimate();
            });
        }
    },

    onRemoveCardio(event) {
        const name = event.currentTarget.dataset.name;
        const picked = this.data.pickedCardio.filter(function (x) { return x.name !== name; });
        this.setData({ pickedCardio: picked }, () => {
            this.refreshEquipment();
            this.refreshSheetBody();
            this.updateEstimate();
        });
    },

    onRemoveStrength(event) {
        const name = event.currentTarget.dataset.name;
        const list = this.data.strengthExercises.filter(function (x) { return x.name !== name; });
        this.setData({ strengthExercises: list }, () => {
            this.refreshEquipment();
            this.refreshSheetBody();
            this.updateEstimate();
        });
    },

    onSetInput(event) {
        const ex = Number(event.currentTarget.dataset.ex);
        const si = Number(event.currentTarget.dataset.set);
        const field = event.currentTarget.dataset.field;
        const key = 'strengthExercises[' + ex + '].sets[' + si + '].' + field;
        this.setData({ [key]: event.detail.value }, () => this.updateEstimate());
    },

    onAddSet(event) {
        const ex = Number(event.currentTarget.dataset.ex);
        const list = this.data.strengthExercises.slice();
        if (!list[ex]) return;
        const sets = list[ex].sets.slice();
        const last = sets[sets.length - 1] || { kg: '', reps: '12' };
        sets.push(newSet(last.kg, last.reps));
        this.setData({ ['strengthExercises[' + ex + '].sets']: sets }, () => this.updateEstimate());
    },

    onFinishSet(event) {
        this.onAddSet(event);
        this.startRest(this.data.restSeconds);
        wx.showToast({ title: '组间休息 ' + this.data.restSeconds + ' 秒', icon: 'none', duration: 1200 });
    },

    onRemoveSet(event) {
        const ex = Number(event.currentTarget.dataset.ex);
        const si = Number(event.currentTarget.dataset.set);
        const list = this.data.strengthExercises.slice();
        if (!list[ex]) return;
        const sets = list[ex].sets.slice();
        if (sets.length <= 1) {
            wx.showToast({ title: '至少保留一组', icon: 'none' });
            return;
        }
        sets.splice(si, 1);
        this.setData({ ['strengthExercises[' + ex + '].sets']: sets }, () => this.updateEstimate());
    },

    onDurationInput(event) {
        this.setData({ durationMin: event.detail.value, durationTouched: true }, () => this.updateEstimate());
    },

    onDurationTap(event) {
        this.setData({ durationMin: String(event.currentTarget.dataset.min), durationTouched: true }, () => this.updateEstimate());
    },

    onAutoDuration() {
        this.setData({ durationMin: String(this.data.suggestedDuration), durationTouched: false }, () => this.updateEstimate());
    },

    onNoteInput(event) {
        this.setData({ logNote: event.detail.value });
    },

    updateEstimate() {
        const cardio = this.data.pickedCardio;
        const strength = this.data.strengthExercises;
        const metList = cardio.map(function (x) { return Number(x.met || 0); })
            .concat(strength.map(function (x) { return Number(x.met || 0); }));
        const vol = calcStrengthVolume(strength);
        const strengthMin = calcStrengthMinutes(strength);
        const suggested = strengthMin + cardio.length * 20;
        const patch = {
            strengthVolumeText: formatVolume(vol.volume),
            strengthSetCount: vol.sets,
            suggestedDuration: suggested,
        };
        if (!this.data.durationTouched && suggested > 0) {
            patch.durationMin = String(suggested);
        }
        if (metList.length === 0) {
            patch.kcalEstimate = 0;
            this.setData(patch, () => this.refreshSheetBody());
            return;
        }
        const avgMet = metList.reduce(function (a, b) { return a + b; }, 0) / metList.length;
        patch.kcalEstimate = calcWorkoutKcal(avgMet, Number(this.data.durationMin), this.data.weightKg);
        this.setData(patch, () => this.refreshSheetBody());
    },

    async confirmLog() {
        if (this.data.saving) return;
        const logDate = (this.data.logDate || '').trim();
        const minutes = Number(this.data.durationMin);
        const cardio = this.data.pickedCardio;
        const strength = this.data.strengthExercises;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(logDate)) {
            wx.showToast({ title: '日期格式应为 YYYY-MM-DD', icon: 'none' });
            return;
        }
        if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 600) {
            wx.showToast({ title: '请填写正确的运动时长', icon: 'none' });
            return;
        }
        if (cardio.length === 0 && strength.length === 0) {
            wx.showToast({ title: '请至少选择一项器械或运动', icon: 'none' });
            return;
        }
        const normalized = [];
        for (let i = 0; i < strength.length; i++) {
            const ex = strength[i];
            const sets = [];
            for (let j = 0; j < ex.sets.length; j++) {
                const kg = Number(ex.sets[j].kg);
                const reps = Number(ex.sets[j].reps);
                if (!Number.isFinite(reps) || reps <= 0) {
                    wx.showToast({ title: '请填写「' + ex.name + '」的次数', icon: 'none' });
                    return;
                }
                if (!Number.isFinite(kg) || kg < 0) {
                    wx.showToast({ title: '请填写「' + ex.name + '」的重量', icon: 'none' });
                    return;
                }
                sets.push({ kg: kg, reps: Math.round(reps) });
            }
            normalized.push({ name: ex.name, muscles: ex.muscles || [], sets: sets });
        }
        const prs = detectPrs(this._allWorkouts || [], normalized, this.data.editingId);
        this.setData({ saving: true });
        const allNames = cardio.map(function (x) { return x.name; })
            .concat(normalized.map(function (x) { return x.name; }));
        const payload = {
            log_date: logDate,
            duration_min: Math.round(minutes),
            kcal: Number(this.data.kcalEstimate || 0),
            equipment: allNames.join(','),
            sets_json: normalized.length > 0 ? JSON.stringify(normalized) : '',
            note: (this.data.logNote || '').trim(),
        };
        const editingId = this.data.editingId;
        const { error } = editingId
            ? await workoutStore.update(editingId, payload)
            : await workoutStore.create(payload);
        setTabBarVisible(this, true);
        this.setData({ saving: false, showLogSheet: false, editingId: '' });
        if (error) {
            wx.showToast({ title: error.message || '保存失败', icon: 'none' });
            return;
        }
        this.onRestReset();
        await this.load();
        const streak = streakInfo(this._allWorkouts || [], this.data.today);
        const hitBadge = !editingId && logDate === this.data.today
            ? streak.badges.find(function (b) { return b.days === streak.current; })
            : null;
        if (prs.length > 0 || hitBadge) {
            const lines = prs.map(function (pr) {
                return pr.name + '：' + pr.beforeKg + 'kg → ' + pr.nowKg + 'kg，新纪录';
            });
            if (hitBadge) lines.push('连续打卡 ' + streak.current + ' 天，解锁「' + hitBadge.label + '」');
            wx.showModal({
                title: prs.length > 0 ? 'PR 刷新了' : '连续打卡达成',
                content: lines.join('\n'),
                showCancel: false,
                confirmText: '夯',
            });
        } else {
            wx.showToast({ title: editingId ? '已保存修改' : '今日已夯，已记录', icon: 'success' });
        }
        if (editingId && logDate !== this.data.selectedDate) {
            const parts = logDate.split('-');
            this.setData({
                calYear: Number(parts[0]),
                calMonth: Number(parts[1]),
                calTitle: Number(parts[0]) + ' 年 ' + Number(parts[1]) + ' 月',
                selectedDate: logDate,
            }, () => {
                this.refreshCalendar();
                this.refreshSelected();
            });
        }
    },

    onDeleteWorkout(event) {
        const id = event.currentTarget.dataset.id;
        const self = this;
        wx.showModal({
            title: '删除这条运动记录',
            content: '删除后对应日期的「夯」标记也会消失，确定吗？',
            success(res) {
                if (!res.confirm) return;
                self.removeWorkout(id);
            },
        });
    },

    async removeWorkout(id) {
        const { error } = await workoutStore.remove(id);
        if (error) {
            wx.showToast({ title: error.message || '删除失败', icon: 'none' });
            return;
        }
        wx.showToast({ title: '已删除', icon: 'success' });
        await this.load();
    },

    openActivitySheet() {
        setTabBarVisible(this, false);
        this.setData({
            showLogSheet: false,
            showIndexSheet: false,
            showActivitySheet: true,
            activityError: '',
            activityResult: null,
        });
    },

    closeActivitySheet() {
        setTabBarVisible(this, true);
        this.setData({ showActivitySheet: false });
    },

    onActivityInput(event) {
        this.setData({ activityInput: String(event.detail.value || '') });
    },

    onActivityPreset(event) {
        this.setData({ activityInput: String(event.currentTarget.dataset.text || '') });
    },

    async onAnalyzeActivity() {
        if (this.data.activityAnalyzing) return;
        const text = (this.data.activityInput || '').trim();
        if (!text) {
            wx.showToast({ title: '请填写活动与时长，例如「洗车 2 小时」', icon: 'none' });
            return;
        }
        this.setData({ activityAnalyzing: true, activityError: '', activityResult: null });
        try {
            const result = await estimateActivity(text, this.data.weightKg);
            this.setData({ activityResult: result, activityAnalyzing: false });
        } catch (err) {
            this.setData({
                activityAnalyzing: false,
                activityError: (err && err.message) || '换算失败，请重试或换个说法',
            });
        }
    },

    onActivityResultInput(event) {
        const field = String(event.currentTarget.dataset.field || '');
        if (field !== 'minutes' && field !== 'kcal') return;
        const raw = String(event.detail.value || '').replace(/[^\d]/g, '').slice(0, 5);
        if (!this.data.activityResult) return;
        const patch = {};
        patch['activityResult.' + field] = Number(raw) || 0;
        this.setData(patch);
    },

    async onSaveActivity() {
        if (this.data.activitySaving || !this.data.activityResult) return;
        const result = this.data.activityResult;
        const minutes = Math.round(Number(result.minutes) || 0);
        const kcal = Math.round(Number(result.kcal) || 0);
        if (minutes < 1 || minutes > 720 || kcal < 0 || kcal > 3000) {
            wx.showToast({ title: '请检查时长与热量数值', icon: 'none' });
            return;
        }
        this.setData({ activitySaving: true });
        const { error } = await saveActivityLog(dateStr(), Object.assign({}, result, { minutes: minutes, kcal: kcal }));
        this.setData({ activitySaving: false });
        if (error) {
            wx.showToast({ title: error.message || '保存失败', icon: 'none' });
            return;
        }
        this.closeActivitySheet();
        wx.showToast({ title: '已计入今日活动消耗', icon: 'success' });
        await this.load();
    },

    onDeleteActivity(event) {
        const id = event.currentTarget.dataset.id;
        const self = this;
        wx.showModal({
            title: '删除这条日常活动',
            content: '删除后今日活动消耗会同步减少，确定吗？',
            success(res) {
                if (!res.confirm) return;
                self.removeActivity(id);
            },
        });
    },

    async removeActivity(id) {
        const { error } = await activityStore.remove(id);
        if (error) {
            wx.showToast({ title: error.message || '删除失败', icon: 'none' });
            return;
        }
        wx.showToast({ title: '已删除', icon: 'success' });
        await this.load();
    },

    // ==================== 器械 AI 拍照识图 ====================
    openEquipmentPhoto() {
        const now = Date.now();
        if (this._equipCooldownUntil && now < this._equipCooldownUntil) {
            wx.showToast({ title: 'AI 限流冷却中，还剩 ' + Math.ceil((this._equipCooldownUntil - now) / 1000) + ' 秒，可先手动搜索', icon: 'none' });
            return;
        }
        if (now - this.data.lastEquipPhotoAt < 1200) {
            wx.showToast({ title: '请稍等一下再识别', icon: 'none' });
            return;
        }
        this._equipBase64 = '';
        setTabBarVisible(this, false);
        this.setData({
            showEquipPhotoSheet: true,
            equipPhotoPath: '',
            equipPhotoResult: null,
            equipPhotoError: '',
            equipPhotoElapsedText: '',
            equipAnalyzing: false,
        });
        const self = this;
        wx.chooseMedia({
            count: 1,
            mediaType: ['image'],
            sourceType: ['camera', 'album'],
            sizeType: ['compressed'],
            success(res) {
                const file = res.tempFiles && res.tempFiles[0];
                if (!file) {
                    self.closeEquipmentPhoto();
                    return;
                }
                self.analyzeEquipmentPhoto(file.tempFilePath, '', Number(file.size || 0) <= 90 * 1024);
            },
            fail() {
                self.closeEquipmentPhoto();
            },
        });
    },

    async analyzeEquipmentPhoto(filePath, cachedBase64, skipCompress) {
        if (this.data.equipAnalyzing) return;
        const startedAt = Date.now();
        const hasCache = !!cachedBase64;
        this.setData({
            lastEquipPhotoAt: Date.now(),
            equipPhotoPath: filePath,
            equipPhotoResult: null,
            equipPhotoError: '',
            equipPhotoElapsedText: '',
            equipAnalyzing: true,
            equipPhotoStage: hasCache || skipCompress ? 'recognize' : 'compress',
        });
        try {
            const tasks = [
                resolveVisionModel(),
                hasCache ? Promise.resolve(cachedBase64) : this.loadEquipBase64(filePath, !!skipCompress),
            ];
            const [model, base64] = await Promise.all(tasks);
            this.setData({ equipPhotoStage: 'recognize' });
            const result = await recognizeEquipmentFromBase64(base64, model);
            const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
            this.setData({
                equipAnalyzing: false,
                equipPhotoStage: '',
                equipPhotoElapsedText: '识别完成 · 耗时 ' + elapsed + ' 秒',
                equipPhotoResult: result,
            });
        } catch (err) {
            this.setData({ equipAnalyzing: false, equipPhotoStage: '', equipPhotoError: describeEquipError(err) });
            if (isRateLimitError(err)) this.startEquipCooldown(60);
        }
    },

    async loadEquipBase64(filePath, skipCompress) {
        let target = filePath;
        if (!skipCompress) {
            target = await new Promise(function (resolve) {
                wx.compressImage({
                    src: filePath,
                    quality: 65,
                    compressedWidth: 768,
                    success(res) { resolve(res.tempFilePath || filePath); },
                    fail() { resolve(filePath); },
                });
            });
        }
        const base64 = await new Promise(function (resolve, reject) {
            wx.getFileSystemManager().readFile({
                filePath: target,
                encoding: 'base64',
                success(res) {
                    if (!res.data || res.data.length > 2 * 1024 * 1024) {
                        reject(new Error('图片过大，请重新拍摄或选择更小的图片'));
                        return;
                    }
                    resolve(res.data);
                },
                fail() { reject(new Error('读取照片失败，请重新选择')); },
            });
        });
        this._equipBase64 = base64;
        return base64;
    },

    startEquipCooldown(seconds) {
        const self = this;
        this._equipCooldownUntil = Date.now() + seconds * 1000;
        if (this._equipCooldownTimer) clearInterval(this._equipCooldownTimer);
        const tick = function () {
            const remain = Math.ceil((self._equipCooldownUntil - Date.now()) / 1000);
            if (remain <= 0) {
                clearInterval(self._equipCooldownTimer);
                self._equipCooldownTimer = null;
                self._equipCooldownUntil = 0;
                self.setData({ equipRetryWaitSec: 0 });
                return;
            }
            self.setData({ equipRetryWaitSec: remain });
        };
        tick();
        this._equipCooldownTimer = setInterval(tick, 1000);
    },

    retryEquipmentPhoto() {
        if (this._equipCooldownUntil && Date.now() < this._equipCooldownUntil) {
            wx.showToast({ title: '冷却中，还剩 ' + this.data.equipRetryWaitSec + ' 秒', icon: 'none' });
            return;
        }
        if (this.data.equipPhotoPath) {
            this.analyzeEquipmentPhoto(this.data.equipPhotoPath, this._equipBase64 || '');
        } else {
            this.openEquipmentPhoto();
        }
    },

    closeEquipmentPhoto() {
        this._equipBase64 = '';
        this.setData({ showEquipPhotoSheet: false, equipAnalyzing: false, equipPhotoStage: '' });
        setTabBarVisible(this, true);
    },

    onEquipCandidatePick(event) {
        const name = event.currentTarget.dataset.name;
        this.closeEquipmentPhoto();
        this.setData({ showIndexSheet: false });
        this.openLogWithPreset(name);
    },

    onEquipManualSearch() {
        this.closeEquipmentPhoto();
        this.setData({ showLogSheet: false, showIndexSheet: false, indexKeyword: '', indexMode: 'category' }, () => this.openIndex());
    },

    onEquipSearchByLabel() {
        const label = this.data.equipPhotoResult && this.data.equipPhotoResult.label;
        this.closeEquipmentPhoto();
        this.setData({ showLogSheet: false, showIndexSheet: false, indexKeyword: label || '', indexMode: 'category' }, () => this.openIndex());
    },

    noop() {},
});

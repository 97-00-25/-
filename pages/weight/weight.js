const {
    weightStore,
    dateStr,
    shiftDate,
    round1,
    restoreAuth,
    loadSettings,
    listWeightsSince,
} = require('../../utils/data');

Page({
    data: {
        authState: 'checking',
        weightInput: '',
        dateInput: '',
        bodyFatInput: '',
        noteInput: '',
        saving: false,
        latestWeightText: '',
        targetWeightText: '',
        deltaText: '',
        deltaClass: '',
        weightTip: '',
        bars: [],
        records: [],
    },

    onShow() {
        if (this.getTabBar) {
            const bar = this.getTabBar();
            if (bar && bar.syncSelected) bar.syncSelected(3);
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
        const startDate = shiftDate(dateStr(), -90);
        const [weightsResult, settingsResult] = await Promise.all([
            listWeightsSince(startDate),
            loadSettings(),
        ]);
        if (weightsResult.error || settingsResult.error) {
            wx.showToast({ title: '同步失败，请重试', icon: 'none' });
            return;
        }
        const weights = weightsResult.data;
        const settings = settingsResult.data;
        const records = weights.map(function (row) {
            return {
                id: row.id,
                log_date: row.log_date,
                weight_text: String(round1(row.weight_kg)),
                fat_text: row.body_fat_pct ? String(round1(row.body_fat_pct)) : '',
                note: row.note || '',
            };
        });

        let latestWeightText = '';
        let deltaText = '';
        let deltaClass = '';
        let weightTip = '坚持晨起空腹称重，看趋势比看单日更重要';
        if (weights.length > 0) {
            const latest = Number(weights[0].weight_kg);
            latestWeightText = String(round1(latest));
            const target = Number(settings.target_weight_kg);
            const diff = round1(latest - target);
            if (diff > 0) {
                weightTip = '距离目标体重还有 ' + diff + ' kg';
            } else {
                weightTip = '已达到目标体重，继续保持';
            }
            if (weights.length > 1) {
                const delta = round1(latest - Number(weights[1].weight_kg));
                deltaText = (delta > 0 ? '+' : '') + delta + ' kg';
                deltaClass = delta > 0 ? 'delta-up' : (delta < 0 ? 'delta-down' : '');
            } else {
                deltaText = '首条记录';
            }
        }

        const recent = weights.slice(0, 14).reverse();
        let bars = [];
        if (recent.length > 0) {
            const values = recent.map(function (row) { return Number(row.weight_kg); });
            const min = Math.min.apply(null, values);
            const max = Math.max.apply(null, values);
            const span = max - min;
            bars = recent.map(function (row, index) {
                const w = Number(row.weight_kg);
                const heightPct = span < 0.1 ? 60 : Math.round(20 + 80 * (w - min) / span);
                const dateParts = row.log_date.split('-');
                return {
                    key: String(row.id),
                    dateLabel: Number(dateParts[1]) + '/' + Number(dateParts[2]),
                    weightText: String(round1(w)),
                    heightPct: heightPct,
                    isLatest: index === recent.length - 1,
                };
            });
        }

        this.setData({
            dateInput: this.data.dateInput || dateStr(),
            latestWeightText: latestWeightText,
            targetWeightText: String(round1(settings.target_weight_kg)),
            deltaText: deltaText,
            deltaClass: deltaClass,
            weightTip: weightTip,
            bars: bars,
            records: records,
        });
    },

    onInput(event) {
        this.setData({ [event.currentTarget.dataset.key]: event.detail.value });
    },

    async saveWeight() {
        if (this.data.saving) return;
        const value = Number(this.data.weightInput);
        const logDate = (this.data.dateInput || '').trim();
        if (!Number.isFinite(value) || value < 25 || value > 300) {
            wx.showToast({ title: '请输入合理体重 (25–300 kg)', icon: 'none' });
            return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(logDate)) {
            wx.showToast({ title: '日期格式应为 YYYY-MM-DD', icon: 'none' });
            return;
        }
        const fatText = (this.data.bodyFatInput || '').trim();
        const fat = fatText === '' ? null : Number(fatText);
        if (fat !== null && (!Number.isFinite(fat) || fat < 3 || fat > 70)) {
            wx.showToast({ title: '体脂率应在 3–70 之间', icon: 'none' });
            return;
        }
        this.setData({ saving: true });
        const payload = {
            log_date: logDate,
            weight_kg: round1(value),
            note: (this.data.noteInput || '').trim() || null,
        };
        if (fat !== null) payload.body_fat_pct = round1(fat);
        const { error } = await weightStore.create(payload);
        this.setData({ saving: false });
        if (error) {
            wx.showToast({ title: error.message || '保存失败', icon: 'none' });
            return;
        }
        this.setData({ weightInput: '', bodyFatInput: '', noteInput: '' });
        wx.showToast({ title: '已记录', icon: 'success' });
        await this.load();
    },

    onDelete(event) {
        const id = event.currentTarget.dataset.id;
        const self = this;
        wx.showModal({
            title: '删除这条体重记录',
            content: '删除后无法恢复，确定继续吗？',
            success(res) {
                if (!res.confirm) return;
                self.removeRecord(id);
            },
        });
    },

    async removeRecord(id) {
        const { error } = await weightStore.remove(id);
        if (error) {
            wx.showToast({ title: error.message || '删除失败', icon: 'none' });
            return;
        }
        wx.showToast({ title: '已删除', icon: 'success' });
        await this.load();
    },

    async onSignedIn() {
        await getApp().ensureSession();
        await this.load();
    },
});

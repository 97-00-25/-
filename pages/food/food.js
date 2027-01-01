const {
    BRANDS,
    CATEGORIES,
    IMPORT_BRANDS,
    BRAND_COLORS,
    FOODS,
    QUICK_DRINKS,
    iconOf,
    queryFoods,
} = require('../../utils/foods');
const {
    mealStore,
    customFoodStore,
    dateStr,
    round1,
    mealLabel,
    restoreAuth,
    loadSettings,
    listMealsByDate,
    listMealsSince,
    shiftDate,
} = require('../../utils/data');
const { frequentFoods, mealsOnDate } = require('../../utils/insights');
const { estimateFoodPhoto, describeError, resolveVisionModel } = require('../../utils/estimate');
const {
    PHOTO_RATIO_PRESETS,
    decoratePhotoItem,
    sumPhotoItems,
    photoItemNote,
    itemsFromEstimate,
} = require('../../utils/photo-portion');
const { setTabBarVisible, debounce } = require('../../utils/ui');
const { isCheatDay, toggleCheatDay, getCheatBonus } = require('../../utils/cheat');

const MEAL_TYPES = [
    { type: 'breakfast', label: '早餐' },
    { type: 'lunch', label: '午餐' },
    { type: 'dinner', label: '晚餐' },
    { type: 'snack', label: '加餐' },
];

function brandStyle(brand) {
    const color = BRAND_COLORS[brand] || '#2F7D57';
    return {
        icon: iconOf(brand),
        brandColor: color,
        brandBg: hexToRgba(color, 0.11),
    };
}

function hexToRgba(hex, alpha) {
    const clean = String(hex || '#2F7D57').replace('#', '');
    if (clean.length !== 6) return 'rgba(47,125,87,' + alpha + ')';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
}

function decorate(food) {
    return Object.assign({}, food, brandStyle(food.brand));
}

function defaultMealType() {
    const hour = new Date().getHours();
    if (hour < 10) return 'breakfast';
    if (hour < 15) return 'lunch';
    if (hour < 21) return 'dinner';
    return 'snack';
}

function mealAdvice(row) {
    const kcal = Number(row.kcal || 0);
    const p = Number(row.protein_g || 0);
    const f = Number(row.fat_g || 0);
    const c = Number(row.carbs_g || 0);
    const tips = [];
    if (kcal >= 600) tips.push('单份热量较高，可考虑半份或减少主食');
    if (p >= 20) tips.push('蛋白质较充足，有利减脂期保住肌肉');
    else if (kcal >= 300 && p < 10) tips.push('蛋白质偏少，可搭配鸡蛋、牛奶或鸡胸肉');
    if (kcal > 0 && f * 9 / kcal > 0.35) tips.push('脂肪供能占比偏高，当天其余餐少放油');
    if (c >= 50) tips.push('碳水较多，适合训练前后吃，休息日可减半');
    if (kcal > 0 && kcal < 250) tips.push('热量较低，可配优质蛋白提升饱腹感');
    if (tips.length === 0) tips.push('营养搭配较均衡，按份量记录即可');
    if (String(row.note || '').indexOf('AI') >= 0) {
        tips.push('本条为 AI 拍照估算，数值仅作参考，可自行微调');
    }
    return tips;
}

function macroPercent(grams, factor, kcal) {
    if (!kcal || kcal <= 0) return 0;
    return Math.round(Number(grams || 0) * factor / kcal * 100);
}

Page({
    data: {
        authState: 'checking',
        brands: BRANDS.map(function (name) {
            return { name: name, icon: iconOf(name) };
        }),
        importBrands: IMPORT_BRANDS.map(function (name) {
            return { name: name, icon: iconOf(name) };
        }),
        categories: CATEGORIES,
        activeBrand: '全部',
        activeCategory: '全部',
        keyword: '',
        foods: [],
        visibleFoods: [],
        foodsExpanded: false,
        foodCount: 0,
        customCount: 0,
        mealTypes: MEAL_TYPES,
        qtyOptions: [0.5, 1, 1.5, 2],
        todayMeals: [],
        todayTotalKcal: 0,
        todayProtein: 0,
        todayFat: 0,
        todayCarbs: 0,
        todayAdvice: '',
        todayCheat: false,
        cheatBonus: 600,
        showMealDetail: false,
        mealDetail: null,

        showPicker: false,
        selectedFood: {},
        pickerMealType: 'lunch',
        pickerQuantity: 1,
        pickerDate: '',
        pickerKcal: 0,

        showCustom: false,
        customName: '',
        customKcal: '',
        customProtein: '',
        customFat: '',
        customCarbs: '',

        showImport: false,
        importMode: 'batch',
        importBrand: '罗森',
        importKeyword: '',
        importFoods: [],
        importMealType: 'lunch',
        importDate: '',

        newFoodBrand: '罗森',
        newFoodName: '',
        newFoodKcal: '',
        newFoodProtein: '',
        newFoodFat: '',
        newFoodCarbs: '',
        newFoodUnit: '份',

        showPhoto: false,
        photoPath: '',
        analyzing: false,
        photoStage: '',
        photoError: '',
        photoResult: null,
        photoDishHint: 'auto',
        photoDishOptions: [
            { value: 'auto', label: '自动识别' },
            { value: '1', label: '1 个' },
            { value: '2', label: '2 个' },
            { value: '3', label: '3 个' },
            { value: '4', label: '4 个' },
            { value: '5', label: '5 个以上' },
        ],
        photoRatioPresets: PHOTO_RATIO_PRESETS,
        photoSummary: null,
        photoElapsedText: '',
        photoMealType: 'lunch',
        photoSaveLibrary: false,
        quickDrinks: QUICK_DRINKS,
        frequentFoods: [],
        yesterdayCount: 0,
        yesterdayKcal: 0,
        yesterdayText: '',
        lastPhotoAt: 0,
        saving: false,
    },

    onShow() {
        setTabBarVisible(this, true);
        if (this.getTabBar) {
            const bar = this.getTabBar();
            if (bar && bar.syncSelected) bar.syncSelected(1);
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
        await Promise.all([this.refreshFoods(), this.refreshToday()]);
    },

    async refreshFoods(force) {
        // 自定义菜品缓存 60 秒：搜索/切品牌只做本地过滤，不再每次查云端
        const now = Date.now();
        if (!force && this._customFoods && now - (this._customFoodsAt || 0) < 60000) {
            const cached = this._customFoods;
            const cachedList = queryFoods(this.data.activeBrand, this.data.activeCategory, this.data.keyword, cached);
            const cachedDecorated = cachedList.map(decorate);
            this.setData({
                foods: cachedDecorated,
                visibleFoods: this.data.foodsExpanded ? cachedDecorated : cachedDecorated.slice(0, 6),
                foodCount: cachedList.length,
                customCount: cached.length,
            });
            return;
        }
        const customResult = await customFoodStore.list();
        const customs = customResult.error ? [] : (customResult.data || []);
        this._customFoods = customs;
        this._customFoodsAt = now;
        const list = queryFoods(this.data.activeBrand, this.data.activeCategory, this.data.keyword, customs);
        const decorated = list.map(decorate);
        this.setData({
            foods: decorated,
            visibleFoods: this.data.foodsExpanded ? decorated : decorated.slice(0, 6),
            foodCount: list.length,
            customCount: customs.length,
        });
    },

    async refreshToday() {
        // 页面加载时预热识图模型，首次拍照免去等待模型列表
        resolveVisionModel().catch(function () {});
        const today = dateStr();
        const [result, settingsResult, recentResult] = await Promise.all([
            listMealsByDate(today),
            loadSettings(),
            listMealsSince(shiftDate(today, -30)),
        ]);
        if (result.error) {
            wx.showToast({ title: '读取记录失败', icon: 'none' });
            return;
        }
        let total = 0;
        let totalP = 0;
        let totalF = 0;
        let totalC = 0;
        const raw = result.data || [];
        const meals = raw.map(function (row) {
            const qty = Number(row.quantity || 1);
            const protein = round1(Number(row.protein_g || 0));
            const fat = round1(Number(row.fat_g || 0));
            const carbs = round1(Number(row.carbs_g || 0));
            const kcal = Number(row.kcal || 0);
            total += kcal;
            totalP += protein;
            totalF += fat;
            totalC += carbs;
            return {
                id: row.id,
                meal_label: mealLabel(row.meal_type),
                brand: row.brand,
                icon: iconOf(row.brand),
                food_name: row.food_name,
                qty_text: qty === 1 ? '1 份' : round1(qty) + ' 份',
                kcal_text: String(Math.round(kcal)),
                protein_g: protein,
                fat_g: fat,
                carbs_g: carbs,
                note: row.note || '',
                has_macro: protein > 0 || fat > 0 || carbs > 0,
                advice_text: mealAdvice({
                    kcal: kcal,
                    protein_g: protein,
                    fat_g: fat,
                    carbs_g: carbs,
                    note: row.note || '',
                }).join(' · '),
            };
        });
        const settings = settingsResult && !settingsResult.error ? settingsResult.data : {};
        const proteinTarget = Number(settings.protein_target_g || 0);
        const todayCheat = isCheatDay(today);
        const cheatBonus = getCheatBonus();
        // 放纵餐日目标上浮放纵额度，余量按上浮后算
        const kcalTarget = Number(settings.daily_kcal_target || 0) + (todayCheat ? cheatBonus : 0);
        let advice = '';
        if (meals.length === 0) {
            advice = '点任意食物可查看营养成分与建议';
        } else {
            const parts = [];
            if (proteinTarget > 0) {
                const diff = Math.round(proteinTarget - totalP);
                parts.push(diff > 0 ? '蛋白还差 ' + diff + ' g' : '蛋白已达标（超 ' + Math.abs(diff) + ' g）');
            }
            if (todayCheat) parts.push('爽一下 · 放纵餐日，目标已上浮 ' + cheatBonus + ' kcal');
            if (kcalTarget > 0) {
                const diffK = Math.round(kcalTarget - total);
                parts.push(diffK > 0 ? '热量余量 ' + diffK + ' kcal' : '已超目标 ' + Math.abs(diffK) + ' kcal');
            }
            parts.push('点记录可看明细与建议');
            advice = parts.join(' · ');
        }
        const recentMeals = recentResult && !recentResult.error ? (recentResult.data || []) : [];
        const yesterdayRows = mealsOnDate(recentMeals, shiftDate(today, -1));
        const yesterdayKcal = Math.round(yesterdayRows.reduce(function (a, r) { return a + Number(r.kcal || 0); }, 0));
        this._yesterdayMeals = yesterdayRows;
        this.setData({
            frequentFoods: frequentFoods(recentMeals, 8).map(function (item) {
                return Object.assign({}, item, { icon: iconOf(item.brand) });
            }),
            yesterdayCount: yesterdayRows.length,
            yesterdayKcal: yesterdayKcal,
            yesterdayText: yesterdayRows.length > 0
                ? '昨天记了 ' + yesterdayRows.length + ' 项 · ' + yesterdayKcal + ' kcal，整份复制到今天'
                : '',
            todayMeals: meals,
            todayTotalKcal: Math.round(total),
            todayProtein: round1(totalP),
            todayFat: round1(totalF),
            todayCarbs: round1(totalC),
            todayAdvice: advice,
            todayCheat: todayCheat,
            cheatBonus: cheatBonus,
        });
    },

    // 放纵餐按天标记：标记后当天状态变「爽一下」，目标上浮放纵额度
    async onToggleCheat() {
        const marked = toggleCheatDay(dateStr());
        wx.showToast({ title: marked ? '爽一下，今天放纵餐' : '已取消放纵餐', icon: 'none' });
        await this.load();
    },

    // 常用食物一键记：按上次的量记入今天，餐次按当前时间
    async onFrequentTap(event) {
        if (this.data.saving) return;
        const key = event.currentTarget.dataset.key;
        const item = this.data.frequentFoods.find(function (x) { return x.key === key; });
        if (!item) return;
        this.setData({ saving: true });
        const { error } = await mealStore.create({
            log_date: dateStr(),
            meal_type: defaultMealType(),
            brand: item.brand,
            food_name: item.food_name,
            quantity: item.quantity,
            kcal: round1(item.kcal),
            protein_g: round1(item.protein_g),
            fat_g: round1(item.fat_g),
            carbs_g: round1(item.carbs_g),
        });
        this.setData({ saving: false });
        if (error) {
            wx.showToast({ title: error.message || '保存失败', icon: 'none' });
            return;
        }
        wx.showToast({ title: '已记 ' + item.food_name, icon: 'success' });
        await this.refreshToday();
    },

    onCopyYesterday() {
        const rows = this._yesterdayMeals || [];
        if (rows.length === 0 || this.data.saving) return;
        const self = this;
        wx.showModal({
            title: '复制昨天一餐',
            content: '把昨天 ' + rows.length + ' 项（共 ' + this.data.yesterdayKcal + ' kcal）按原餐次复制到今天？',
            confirmText: '复制',
            success(res) {
                if (res.confirm) self.copyYesterdayMeals(rows);
            },
        });
    },

    async copyYesterdayMeals(rows) {
        this.setData({ saving: true });
        const today = dateStr();
        let failed = 0;
        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const { error } = await mealStore.create({
                log_date: today,
                meal_type: row.meal_type,
                brand: row.brand,
                food_name: row.food_name,
                quantity: Number(row.quantity || 1),
                kcal: round1(row.kcal),
                protein_g: round1(row.protein_g),
                fat_g: round1(row.fat_g),
                carbs_g: round1(row.carbs_g),
                note: row.note || '',
            });
            if (error) failed++;
        }
        this.setData({ saving: false });
        wx.showToast({
            title: failed > 0 ? '复制成功 ' + (rows.length - failed) + ' 项，失败 ' + failed + ' 项' : '已复制昨天 ' + rows.length + ' 项',
            icon: failed > 0 ? 'none' : 'success',
        });
        await this.refreshToday();
    },

    onTodayMealTap(event) {
        const id = event.currentTarget.dataset.id;
        const meal = this.data.todayMeals.find(function (x) { return x.id === id; });
        if (!meal) return;
        const kcal = Number(meal.kcal_text || 0);
        const p = Number(meal.protein_g || 0);
        const f = Number(meal.fat_g || 0);
        const c = Number(meal.carbs_g || 0);
        setTabBarVisible(this, false);
        this.setData({
            showMealDetail: true,
            mealDetail: Object.assign({}, meal, {
                protein_pct: macroPercent(p, 4, kcal),
                fat_pct: macroPercent(f, 9, kcal),
                carbs_pct: macroPercent(c, 4, kcal),
                advice_list: mealAdvice({
                    kcal: kcal,
                    protein_g: p,
                    fat_g: f,
                    carbs_g: c,
                    note: meal.note,
                }),
            }),
        });
    },

    closeMealDetail() {
        setTabBarVisible(this, true);
        this.setData({ showMealDetail: false });
    },

    onSearch(event) {
        const value = event.detail.value;
        this.data.keyword = value;
        this.data.foodsExpanded = false;
        if (!this._debouncedSearch) {
            this._debouncedSearch = debounce(() => this.refreshFoods(), 250);
        }
        this._debouncedSearch();
    },

    onBrandTap(event) {
        this.setData({ activeBrand: event.currentTarget.dataset.brand, foodsExpanded: false }, () => this.refreshFoods());
    },

    onCategoryTap(event) {
        this.setData({ activeCategory: event.currentTarget.dataset.category, foodsExpanded: false }, () => this.refreshFoods());
    },

    onToggleFoodsExpanded() {
        const expanded = !this.data.foodsExpanded;
        this.setData({
            foodsExpanded: expanded,
            visibleFoods: expanded ? this.data.foods : this.data.foods.slice(0, 6),
        });
    },

    onFoodTap(event) {
        const id = event.currentTarget.dataset.id;
        const food = this.data.foods.find(function (item) { return item.id === id; });
        if (!food) return;
        setTabBarVisible(this, false);
        this.setData({
            showPicker: true,
            selectedFood: food,
            pickerMealType: defaultMealType(),
            pickerQuantity: 1,
            pickerDate: dateStr(),
            pickerKcal: Math.round(Number(food.kcal) * 1),
        });
    },

    onMealTypeTap(event) {
        const key = event.currentTarget.dataset.field || 'pickerMealType';
        this.setData({ [key]: event.currentTarget.dataset.type });
    },

    onQtyTap(event) {
        const qty = Number(event.currentTarget.dataset.qty);
        this.setData({
            pickerQuantity: qty,
            pickerKcal: Math.round(Number(this.data.selectedFood.kcal || 0) * qty),
        });
    },

    onPickerDateInput(event) {
        this.setData({ pickerDate: event.detail.value });
    },

    closePicker() {
        setTabBarVisible(this, true);
        this.setData({ showPicker: false });
    },

    async confirmAdd() {
        if (this.data.saving) return;
        const food = this.data.selectedFood;
        const qty = Number(this.data.pickerQuantity || 1);
        const logDate = (this.data.pickerDate || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(logDate)) {
            wx.showToast({ title: '日期格式应为 YYYY-MM-DD', icon: 'none' });
            return;
        }
        this.setData({ saving: true });
        const { error } = await mealStore.create({
            log_date: logDate,
            meal_type: this.data.pickerMealType,
            brand: food.brand,
            food_name: food.name,
            quantity: qty,
            kcal: round1(Number(food.kcal) * qty),
            protein_g: round1(Number(food.protein) * qty),
            fat_g: round1(Number(food.fat) * qty),
            carbs_g: round1(Number(food.carbs) * qty),
        });
        this.setData({ saving: false, showPicker: false });
        setTabBarVisible(this, true);
        if (error) {
            wx.showToast({ title: error.message || '保存失败', icon: 'none' });
            return;
        }
        wx.showToast({ title: '已记录', icon: 'success' });
        await this.refreshToday();
    },

    openCustom() {
        setTabBarVisible(this, false);
        this.setData({ showCustom: true, pickerMealType: defaultMealType() });
    },

    closeCustom() {
        setTabBarVisible(this, true);
        this.setData({ showCustom: false });
    },

    onCustomInput(event) {
        this.setData({ [event.currentTarget.dataset.key]: event.detail.value });
    },

    async confirmCustom() {
        if (this.data.saving) return;
        const name = (this.data.customName || '').trim();
        const kcal = Number(this.data.customKcal);
        if (!name) {
            wx.showToast({ title: '请填写食物名称', icon: 'none' });
            return;
        }
        if (!Number.isFinite(kcal) || kcal < 0) {
            wx.showToast({ title: '请填写正确的热量', icon: 'none' });
            return;
        }
        this.setData({ saving: true });
        const { error } = await mealStore.create({
            log_date: dateStr(),
            meal_type: this.data.pickerMealType,
            brand: '自定义',
            food_name: name,
            quantity: 1,
            kcal: round1(kcal),
            protein_g: round1(this.data.customProtein),
            fat_g: round1(this.data.customFat),
            carbs_g: round1(this.data.customCarbs),
        });
        this.setData({
            saving: false,
            showCustom: false,
            customName: '',
            customKcal: '',
            customProtein: '',
            customFat: '',
            customCarbs: '',
        });
        setTabBarVisible(this, true);
        if (error) {
            wx.showToast({ title: error.message || '保存失败', icon: 'none' });
            return;
        }
        wx.showToast({ title: '已记录', icon: 'success' });
        await this.refreshToday();
    },

    onDelete(event) {
        const id = event.currentTarget.dataset.id;
        const self = this;
        wx.showModal({
            title: '删除这条记录',
            content: '删除后无法恢复，确定继续吗？',
            success(res) {
                if (!res.confirm) return;
                self.removeRecord(id);
            },
        });
    },

    async removeRecord(id) {
        const { error } = await mealStore.remove(id);
        if (error) {
            wx.showToast({ title: error.message || '删除失败', icon: 'none' });
            return;
        }
        wx.showToast({ title: '已删除', icon: 'success' });
        await this.refreshToday();
    },

    onDeleteCustom(event) {
        const rawId = String(event.currentTarget.dataset.id || '');
        if (rawId.indexOf('cf_') !== 0) return;
        const id = Number(rawId.slice(3));
        const self = this;
        wx.showModal({
            title: '删除导入菜品',
            content: '仅删除「我的菜品」，不影响内置菜单，确定吗？',
            success(res) {
                if (!res.confirm) return;
                self.removeCustomFood(id);
            },
        });
    },

    async removeCustomFood(id) {
        const { error } = await customFoodStore.remove(id);
        if (error) {
            wx.showToast({ title: error.message || '删除失败', icon: 'none' });
            return;
        }
        wx.showToast({ title: '已删除', icon: 'success' });
        await this.refreshFoods(true);
    },

    // ==================== 导入连锁店菜品 ====================
    openImport() {
        setTabBarVisible(this, false);
        this.setData({
            showImport: true,
            importMode: 'batch',
            importDate: dateStr(),
            importMealType: defaultMealType(),
            newFoodBrand: this.data.activeBrand === '全部' ? '罗森' : this.data.activeBrand,
        });
        this.refreshImportFoods();
    },

    closeImport() {
        setTabBarVisible(this, true);
        this.setData({ showImport: false });
    },

    onImportModeTap(event) {
        this.setData({ importMode: event.currentTarget.dataset.mode }, () => {
            if (this.data.importMode === 'batch') this.refreshImportFoods();
        });
    },

    onImportBrandTap(event) {
        const brand = event.currentTarget.dataset.brand;
        this.setData({ importBrand: brand, newFoodBrand: brand }, () => this.refreshImportFoods());
    },

    onImportSearch(event) {
        this.data.importKeyword = event.detail.value;
        if (!this._debouncedImportSearch) {
            this._debouncedImportSearch = debounce(() => this.refreshImportFoods(), 250);
        }
        this._debouncedImportSearch();
    },

    refreshImportFoods() {
        const kw = (this.data.importKeyword || '').trim().toLowerCase();
        const list = FOODS.filter(function (item) {
            if (item.brand !== this.data.importBrand) return false;
            if (kw && item.name.toLowerCase().indexOf(kw) === -1) return false;
            return true;
        }.bind(this)).map(function (item) {
            return Object.assign(decorate(item), { checked: false });
        });
        this.setData({ importFoods: list });
    },

    onImportCheck(event) {
        const index = Number(event.currentTarget.dataset.index);
        const current = !!this.data.importFoods[index].checked;
        this.setData({ ['importFoods[' + index + '].checked']: !current });
    },

    onImportSelectAll() {
        const list = this.data.importFoods.map(function (item) {
            return Object.assign({}, item, { checked: true });
        });
        this.setData({ importFoods: list });
    },

    onImportClear() {
        const list = this.data.importFoods.map(function (item) {
            return Object.assign({}, item, { checked: false });
        });
        this.setData({ importFoods: list });
    },

    onImportInput(event) {
        this.setData({ [event.currentTarget.dataset.key]: event.detail.value });
    },

    async confirmImportBatch() {
        if (this.data.saving) return;
        const picked = this.data.importFoods.filter(function (item) { return item.checked; });
        if (picked.length === 0) {
            wx.showToast({ title: '请先勾选菜品', icon: 'none' });
            return;
        }
        const logDate = (this.data.importDate || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(logDate)) {
            wx.showToast({ title: '日期格式应为 YYYY-MM-DD', icon: 'none' });
            return;
        }
        this.setData({ saving: true });
        const rows = picked.map(function (food) {
            return {
                log_date: logDate,
                meal_type: this.data.importMealType,
                brand: food.brand,
                food_name: food.name,
                quantity: 1,
                kcal: round1(Number(food.kcal)),
                protein_g: round1(Number(food.protein)),
                fat_g: round1(Number(food.fat)),
                carbs_g: round1(Number(food.carbs)),
            };
        }.bind(this));
        const results = await Promise.all(rows.map(function (row) { return mealStore.create(row); }));
        const failed = results.filter(function (res) { return res.error; });
        this.setData({ saving: false, showImport: false });
        setTabBarVisible(this, true);
        if (failed.length > 0) {
            wx.showToast({ title: '成功 ' + (rows.length - failed.length) + ' 项，失败 ' + failed.length + ' 项', icon: 'none' });
        } else {
            wx.showToast({ title: '已导入 ' + rows.length + ' 项', icon: 'success' });
        }
        await this.refreshToday();
    },

    async saveNewFood(alsoLog) {
        if (this.data.saving) return;
        const name = (this.data.newFoodName || '').trim();
        const kcal = Number(this.data.newFoodKcal);
        if (!name) {
            wx.showToast({ title: '请填写菜品名称', icon: 'none' });
            return;
        }
        if (!Number.isFinite(kcal) || kcal < 0) {
            wx.showToast({ title: '请填写正确的热量', icon: 'none' });
            return;
        }
        const brand = this.data.newFoodBrand || '自定义';
        const payload = {
            brand: brand,
            category: '自定义',
            name: name,
            kcal: round1(kcal),
            protein: round1(this.data.newFoodProtein),
            fat: round1(this.data.newFoodFat),
            carbs: round1(this.data.newFoodCarbs),
            unit: (this.data.newFoodUnit || '份').trim() || '份',
        };
        this.setData({ saving: true });
        const { error } = await customFoodStore.create(payload);
        if (error) {
            this.setData({ saving: false });
            wx.showToast({ title: error.message || '保存失败', icon: 'none' });
            return;
        }
        if (alsoLog) {
            await mealStore.create({
                log_date: dateStr(),
                meal_type: this.data.importMealType,
                brand: brand,
                food_name: name,
                quantity: 1,
                kcal: payload.kcal,
                protein_g: payload.protein,
                fat_g: payload.fat,
                carbs_g: payload.carbs,
            });
        }
        this.setData({
            saving: false,
            showImport: false,
            newFoodName: '',
            newFoodKcal: '',
            newFoodProtein: '',
            newFoodFat: '',
            newFoodCarbs: '',
        });
        setTabBarVisible(this, true);
        wx.showToast({ title: alsoLog ? '已保存并记入今日' : '已加入我的菜品库', icon: 'success' });
        await Promise.all([this.refreshFoods(true), this.refreshToday()]);
    },

    confirmSaveNewFood() {
        this.saveNewFood(false);
    },

    confirmSaveAndLog() {
        this.saveNewFood(true);
    },

    // ==================== 拍照估热量 ====================
    openPhoto() {
        const now = Date.now();
        if (now - this.data.lastPhotoAt < 1500) {
            wx.showToast({ title: '请稍等一下再识别', icon: 'none' });
            return;
        }
        this._photoBase64 = '';
        const self = this;
        wx.chooseMedia({
            count: 1,
            mediaType: ['image'],
            sourceType: ['camera', 'album'],
            sizeType: ['compressed'],
            success(res) {
                const file = res.tempFiles && res.tempFiles[0];
                if (!file) return;
                // chooseMedia 的 compressed 图已足够小则跳过二次压缩，省一次编解码；
                // 饮料瓶身标签字小，保留更高清晰度便于识别
                self.analyzePhoto(file.tempFilePath, '', Number(file.size || 0) <= 220 * 1024);
            },
        });
    },

    async loadPhotoBase64(filePath, skipCompress) {
        const compressedPath = skipCompress ? filePath : await this.compressPhoto(filePath);
        const base64 = await this.readBase64(compressedPath);
        this._photoBase64 = base64;
        return base64;
    },

    async analyzePhoto(filePath, cachedBase64, skipCompress) {
        setTabBarVisible(this, false);
        const startedAt = Date.now();
        const hasCache = !!cachedBase64;
        this.setData({
            lastPhotoAt: Date.now(),
            showPhoto: true,
            photoPath: filePath,
            photoResult: null,
            photoSummary: null,
            photoError: '',
            analyzing: true,
            photoStage: hasCache || skipCompress ? 'recognize' : 'compress',
            photoElapsedText: '',
            photoMealType: defaultMealType(),
            photoSaveLibrary: false,
        });
        try {
            // 模型列表与图片压缩并行，减少首拍等待
            const tasks = [
                resolveVisionModel(),
                hasCache ? Promise.resolve(cachedBase64) : this.loadPhotoBase64(filePath, !!skipCompress),
            ];
            const [model, base64] = await Promise.all(tasks);
            this.setData({ photoStage: 'recognize' });
            const brandHint = this.data.activeBrand === '全部' || this.data.activeBrand === '自定义'
                ? '' : this.data.activeBrand;
            const result = await estimateFoodPhoto(base64, brandHint, model, this.data.photoDishHint);
            const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
            const built = itemsFromEstimate(result, brandHint || '拍照估算');
            this.setData({
                analyzing: false,
                photoStage: '',
                photoElapsedText: '识别到 ' + built.items.length + ' 项 · 耗时 ' + elapsed + ' 秒',
                photoResult: {
                    items: built.items,
                    confidence: built.confidence,
                    confidenceText: built.confidenceText,
                    note: built.note,
                },
                photoSummary: built.summary,
            });
        } catch (err) {
            this.setData({ analyzing: false, photoStage: '', photoError: describeError(err) });
        }
    },

    compressPhoto(filePath) {
        return new Promise(function (resolve) {
            wx.compressImage({
                src: filePath,
                quality: 70,
                compressedWidth: 720,
                success(res) { resolve(res.tempFilePath || filePath); },
                fail() { resolve(filePath); },
            });
        });
    },

    readBase64(filePath) {
        return new Promise(function (resolve, reject) {
            wx.getFileSystemManager().readFile({
                filePath: filePath,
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
    },

    macroKcalOf(values) {
        const p = Number(values.protein) || 0;
        const f = Number(values.fat) || 0;
        const c = Number(values.carbs) || 0;
        return String(Math.round(p * 4 + f * 9 + c * 4));
    },

    retryPhoto() {
        if (this.data.photoPath) {
            this.analyzePhoto(this.data.photoPath, this._photoBase64 || '');
        } else {
            this.openPhoto();
        }
    },

    onPhotoDishHint(event) {
        this.setData({ photoDishHint: event.currentTarget.dataset.value });
    },

    syncPhotoItems(items, extraPatch) {
        const summary = sumPhotoItems(items);
        const patch = Object.assign({
            'photoResult.items': items,
            photoSummary: summary,
        }, extraPatch || {});
        this.setData(patch);
    },

    // AI 识别不出瓶装饮料时，可直接点常见饮品一键填入
    onQuickPick(event) {
        const id = event.currentTarget.dataset.id;
        const item = QUICK_DRINKS.find(function (d) { return d.id === id; });
        if (!item) return;
        const decorated = decoratePhotoItem(Object.assign({}, item, {
            ratio: 100,
            note: '常见饮品快捷选择，按整瓶/整杯估算，请核对瓶身营养表',
            confidence: 'medium',
        }));
        this.setData({
            analyzing: false,
            photoStage: '',
            photoError: '',
            photoElapsedText: '',
            photoResult: {
                items: [decorated],
                confidence: 'medium',
                confidenceText: '常见饮品 · 可微调',
                note: '',
            },
            photoSummary: sumPhotoItems([decorated]),
        });
    },

    // 手动填写模式
    onPhotoManual() {
        const brand = this.data.activeBrand && this.data.activeBrand !== '全部' ? this.data.activeBrand : '';
        const blank = decoratePhotoItem({
            name: '',
            brand: brand,
            kcal: 0,
            protein: 0,
            fat: 0,
            carbs: 0,
            ratio: 100,
            note: '手动录入',
            confidence: 'low',
        });
        this.setData({
            analyzing: false,
            photoStage: '',
            photoError: '',
            photoElapsedText: '',
            photoResult: {
                items: [blank],
                confidence: 'low',
                confidenceText: '手动填写',
                note: '',
            },
            photoSummary: sumPhotoItems([blank]),
        });
    },

    onPhotoItemInput(event) {
        const result = this.data.photoResult;
        if (!result || !result.items) return;
        const index = Number(event.currentTarget.dataset.index);
        const key = event.currentTarget.dataset.key;
        const current = result.items[index];
        if (!current) return;
        const items = result.items.slice();
        const merged = Object.assign({}, current, { [key]: event.detail.value });
        if (key === 'sharePeople') {
            const people = Number(event.detail.value);
            merged.ratio = people > 0 ? String(Math.round(10000 / people) / 100) : '100';
        }
        items[index] = decoratePhotoItem(merged);
        this.syncPhotoItems(items);
    },

    onPhotoRatioPreset(event) {
        const result = this.data.photoResult;
        if (!result || !result.items) return;
        const index = Number(event.currentTarget.dataset.index);
        const ratio = Number(event.currentTarget.dataset.ratio);
        const items = result.items.slice();
        if (!items[index]) return;
        items[index] = decoratePhotoItem(Object.assign({}, items[index], {
            ratio: ratio,
            sharePeople: '',
        }));
        this.syncPhotoItems(items);
    },

    onPhotoAddDish() {
        const result = this.data.photoResult;
        if (!result || !result.items) return;
        if (result.items.length >= 12) {
            wx.showToast({ title: '一次最多记 12 道菜', icon: 'none' });
            return;
        }
        const items = result.items.concat([decoratePhotoItem({
            name: '',
            brand: result.items[0] ? result.items[0].brand : '',
            kcal: 0,
            protein: 0,
            fat: 0,
            carbs: 0,
            ratio: 100,
            confidence: 'low',
            note: '手动补充',
        })]);
        this.syncPhotoItems(items);
    },

    onPhotoRemoveDish(event) {
        const result = this.data.photoResult;
        if (!result || !result.items || result.items.length <= 1) return;
        const index = Number(event.currentTarget.dataset.index);
        const items = result.items.slice();
        items.splice(index, 1);
        this.syncPhotoItems(items);
    },

    onPhotoMealTap(event) {
        this.setData({ photoMealType: event.currentTarget.dataset.type });
    },

    onPhotoSaveToggle() {
        this.setData({ photoSaveLibrary: !this.data.photoSaveLibrary });
    },

    closePhoto() {
        setTabBarVisible(this, true);
        this._photoBase64 = '';
        this.setData({ showPhoto: false, analyzing: false, photoStage: '' });
    },

    async confirmPhotoLog() {
        if (this.data.saving || !this.data.photoResult) return;
        const items = this.data.photoResult.items || [];
        const valid = [];
        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            const kcal = Number(it.kcal);
            if (!Number.isFinite(kcal) || kcal < 0) {
                wx.showToast({ title: '第 ' + (i + 1) + ' 道菜的热量不正确', icon: 'none' });
                return;
            }
            const name = (it.name || '').trim() || ('拍照估算菜品 ' + (i + 1));
            valid.push(Object.assign({}, it, { name: name, kcal: kcal }));
        }
        const summary = sumPhotoItems(valid);
        this.setData({ saving: true });
        const date = dateStr();
        const mealType = this.data.photoMealType;
        for (let i = 0; i < valid.length; i++) {
            const it = valid[i];
            const ratio = Number(it.ratio);
            const { error } = await mealStore.create({
                log_date: date,
                meal_type: mealType,
                brand: it.brand,
                food_name: it.name,
                quantity: Math.max(0.01, Math.round((ratio / 100) * 100) / 100),
                kcal: round1(it.actualKcal),
                protein_g: round1(it.actualProtein),
                fat_g: round1(it.actualFat),
                carbs_g: round1(it.actualCarbs),
                note: photoItemNote(it),
            });
            if (error) {
                this.setData({ saving: false });
                wx.showToast({ title: error.message || '保存失败', icon: 'none' });
                return;
            }
            if (this.data.photoSaveLibrary) {
                await customFoodStore.create({
                    brand: it.brand,
                    category: '自定义',
                    name: it.name,
                    kcal: round1(it.kcal),
                    protein: round1(it.protein),
                    fat: round1(it.fat),
                    carbs: round1(it.carbs),
                    unit: '整份',
                });
            }
        }
        this.setData({ saving: false, showPhoto: false });
        setTabBarVisible(this, true);
        wx.showToast({ title: '已记入 ' + summary.actualKcal + ' kcal', icon: 'success' });
        await Promise.all([this.refreshToday(), this.refreshFoods(true)]);
    },

    async onSignedIn() {
        await getApp().ensureSession();
        await this.load();
    },

    noop() {},
});

const { calcProfile, saveProfile } = require('../../utils/data');

Component({
    options: {
        styleIsolation: 'apply-shared',
    },

    properties: {
        mode: { type: String, value: 'required' },
        initial: { type: Object, value: {} },
    },

    data: {
        heightCm: '',
        weightKg: '',
        age: '',
        gender: 'male',
        preview: null,
        saving: false,
        error: '',
    },

    lifetimes: {
        attached() {
            const initial = this.data.initial || {};
            this.setData({
                heightCm: initial.height_cm ? String(initial.height_cm) : '',
                weightKg: initial.current_weight ? String(initial.current_weight) : '',
                age: initial.age ? String(initial.age) : '',
                gender: initial.gender === 'female' ? 'female' : 'male',
            });
            this.recompute();
        },
    },

    methods: {
        onInput(event) {
            const key = event.currentTarget.dataset.key;
            const patch = {};
            patch[key] = event.detail.value;
            this.setData(patch);
            this.recompute();
        },

        onGenderTap(event) {
            this.setData({ gender: event.currentTarget.dataset.gender });
            this.recompute();
        },

        recompute() {
            const calc = calcProfile({
                height_cm: this.data.heightCm,
                weight_kg: this.data.weightKg,
                age: this.data.age,
                gender: this.data.gender,
            });
            this.setData({ preview: calc, error: '' });
        },

        async save() {
            if (this.data.saving) return;
            if (!this.data.preview) {
                this.setData({ error: '请填写身高 100–250 cm、体重 30–300 kg、年龄 14–100 岁' });
                return;
            }
            this.setData({ saving: true, error: '' });
            const result = await saveProfile({
                height_cm: this.data.heightCm,
                weight_kg: this.data.weightKg,
                age: this.data.age,
                gender: this.data.gender,
            });
            this.setData({ saving: false });
            if (result.error) {
                this.setData({ error: result.error.message || '保存失败，请重试' });
                return;
            }
            this.triggerEvent('done', { calc: result.data.calc });
        },

        onCancel() {
            this.triggerEvent('cancel');
        },
    },
});

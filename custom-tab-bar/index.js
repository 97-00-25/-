// 每个 tab 页都有自己的一份 custom-tab-bar 实例，实例之间靠模块级变量接力：
// 点击时只记录「从哪个位置来」，立即切页；目标页 onShow 时胶囊再从原位置
// 一口气滑到目标位置。旧做法是先在本页滑 150ms 再切页，动画被切页打断、
// 目标页实例又从默认值重播，视觉上就是抽风/跳变。
let currentIndex = 0; // 当前逻辑选中的 tab（动画中途也以它为准）
let pendingFrom = null; // 本次切换的出发位置，目标页消费后清空

Component({
    data: {
        show: true,
        selected: 0,
        animate: false,
        list: [
            { pagePath: '/pages/index/index', text: '今日' },
            { pagePath: '/pages/food/food', text: '饮食' },
            { pagePath: '/pages/workout/workout', text: '运动' },
            { pagePath: '/pages/weight/weight', text: '体重' },
            { pagePath: '/pages/stats/stats', text: '统计' }
        ]
    },
    lifetimes: {
        attached() {
            // 首次挂载先把胶囊放到出发位置（无动画），避免从 0 号位扫过去
            const start = pendingFrom === null ? currentIndex : pendingFrom;
            if (start !== this.data.selected) {
                this.setData({ selected: start, animate: false });
            }
        },
        detached() {
            if (this._syncTimer) clearTimeout(this._syncTimer);
        }
    },
    methods: {
        // 页面 onShow 调用：把胶囊同步到本页位置。
        // 有出发位置时先无动画落到出发点，下一帧再带动画滑到目标；
        // 没有（冷启动/回到前台）就直接定位，不播动画。
        syncSelected(index) {
            const from = pendingFrom;
            pendingFrom = null;
            currentIndex = index;
            if (this._syncTimer) clearTimeout(this._syncTimer);

            if (from === null || from === index) {
                if (this.data.selected !== index || this.data.animate) {
                    this.setData({ selected: index, animate: false });
                }
                return;
            }

            const token = (this._syncToken || 0) + 1;
            this._syncToken = token;
            this.setData({ selected: from, animate: false }, () => {
                // 下一帧再开动画：用 nextTick 对齐渲染帧，避免 setTimeout 的
                // 帧间抖动让胶囊起步忽快忽慢（晃动感主要来源之一）
                const startAnim = () => {
                    if (this._syncToken !== token) return;
                    this.setData({ selected: index, animate: true });
                };
                if (wx.nextTick) wx.nextTick(startAnim);
                else this._syncTimer = setTimeout(startAnim, 16);
            });
        },
        onTap(event) {
            const dataset = event.currentTarget.dataset;
            const index = Number(dataset.index);
            const path = dataset.path;
            if (!path || this._switching) return;
            if (index === currentIndex) return;

            this._switching = true;
            const prev = currentIndex;
            currentIndex = index;
            pendingFrom = prev;
            const token = (this._tapToken || 0) + 1;
            this._tapToken = token;
            const unlock = () => {
                if (this._tapToken === token) this._switching = false;
            };
            // 不等动画，立即切页；胶囊滑动在目标页完成
            wx.switchTab({
                url: path,
                fail: () => {
                    currentIndex = prev;
                    pendingFrom = null;
                    this.syncSelected(prev);
                },
                complete: unlock,
            });
            // complete 迟迟不回时的兜底解锁（token 防误清下一次点击的锁）
            setTimeout(unlock, 600);
        }
    }
});

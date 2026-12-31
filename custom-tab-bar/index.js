Component({
    data: {
        show: true,
        selected: 0,
        list: [
            { pagePath: '/pages/index/index', text: '今日', icon: '/assets/tabbar/home' },
            { pagePath: '/pages/food/food', text: '饮食', icon: '/assets/tabbar/food' },
            { pagePath: '/pages/workout/workout', text: '运动', icon: '/assets/tabbar/workout' },
            { pagePath: '/pages/weight/weight', text: '体重', icon: '/assets/tabbar/weight' },
            { pagePath: '/pages/stats/stats', text: '统计', icon: '/assets/tabbar/stats' }
        ]
    },
    methods: {
        onTap(event) {
            const dataset = event.currentTarget.dataset;
            const index = Number(dataset.index);
            const path = dataset.path;
            if (!path || this._switching) return;
            if (index === this.data.selected) return;

            this._switching = true;
            const prev = this.data.selected;
            // 先让荧光胶囊滑动起来，再切页面，避免生硬跳变
            this.setData({ selected: index });
            setTimeout(() => {
                wx.switchTab({
                    url: path,
                    fail: () => {
                        this.setData({ selected: prev });
                    },
                    complete: () => {
                        this._switching = false;
                    },
                });
                setTimeout(() => {
                    this._switching = false;
                }, 900);
            }, 150);
        }
    }
});

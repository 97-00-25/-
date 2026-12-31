// 弹层打开时隐藏自定义底部导航，避免悬浮胶囊遮挡弹层底部按钮
function setTabBarVisible(page, visible) {
    if (!page || typeof page.getTabBar !== 'function') return;
    const bar = page.getTabBar();
    if (bar && typeof bar.setData === 'function') {
        bar.setData({ show: !!visible });
    }
}

// 搜索输入防抖：停顿 wait 毫秒后才执行，避免每敲一个字就过滤/请求一次
function debounce(fn, wait) {
    let timer = null;
    return function () {
        const args = arguments;
        const self = this;
        if (timer) clearTimeout(timer);
        timer = setTimeout(function () {
            timer = null;
            fn.apply(self, args);
        }, wait || 250);
    };
}

module.exports = { setTabBarVisible, debounce };

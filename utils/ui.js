// 弹层打开时隐藏自定义底部导航，避免悬浮胶囊遮挡弹层底部按钮
function setTabBarVisible(page, visible) {
    if (!page || typeof page.getTabBar !== 'function') return;
    const bar = page.getTabBar();
    if (bar && typeof bar.setData === 'function') {
        bar.setData({ show: !!visible });
    }
}

module.exports = { setTabBarVisible };

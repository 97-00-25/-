const { cloud } = require('./utils/cloud');

try {
    require('@tencent-ai/workbuddy-analytics').init({ applicationId: '__WORKBUDDY_APPLICATION_ID__' });
} catch (_) {}

// 底部手势条那截在内容区外，颜色由微信容器决定。
// 静态配置之外运行时再刷一遍窗口/导航背景，逼容器按深色渲染。
function applyDarkChrome() {
    try {
        wx.setBackgroundColor({
            backgroundColor: '#121316',
            backgroundColorTop: '#121316',
            backgroundColorBottom: '#121316',
        });
    } catch (_) {}
    try {
        wx.setNavigationBarColor({
            frontColor: '#ffffff',
            backgroundColor: '#121316',
        });
    } catch (_) {}
    try {
        wx.setTabBarStyle({
            color: '#A0A5AA',
            selectedColor: '#C8FF36',
            backgroundColor: '#121316',
            borderStyle: 'black',
        });
    } catch (_) {}
}

App({
    globalData: {
        appName: '备赛2066',
    },

    onLaunch() {
        applyDarkChrome();
    },

    onShow() {
        applyDarkChrome();
    },

    ensureSession() {
        if (!this.sessionPromise) {
            this.sessionPromise = cloud.auth.getSession();
        }
        return this.sessionPromise;
    },

    resetSession() {
        this.sessionPromise = null;
    },
});

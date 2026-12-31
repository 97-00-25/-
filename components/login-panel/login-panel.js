// 微信快捷登录组件：wx.login 获取 code，交给 cloud.auth.signInWithWechat 换取会话；成功后触发 signedin 事件。
// 依赖 utils/cloud.js 导出的 { cloud }（createMiniProgramWorkBuddyCloud 创建的唯一实例）。

const { cloud } = require('../../utils/cloud');

Component({
    data: {
        loggingIn: false,
        error: '',
    },

    lifetimes: {
        attached() {
            this.alive = true;
        },
        detached() {
            this.alive = false;
        },
    },

    methods: {
        openPrivacyGuide() {
            const panel = this.selectComponent('#privacyPanel');
            if (panel) panel.openGuide();
        },

        async onWechatLogin() {
            if (this.data.loggingIn) {
                return;
            }
            const panel = this.selectComponent('#privacyPanel');
            if (panel) {
                const agreed = await panel.ensureAgreed();
                if (this.alive === false) return;
                if (!agreed) {
                    this.setData({ error: '需同意《用户隐私保护指引》后才能登录' });
                    return;
                }
            }
            this.setData({ loggingIn: true, error: '' });

            wx.login({
                success: (result) => {
                    const code = result && result.code;
                    if (!code) {
                        this.failLogin('wx.login', '微信登录未完成，请重试', '获取微信登录凭证失败，请重试');
                        return;
                    }
                    let appid = '';
                    try {
                        appid = wx.getAccountInfoSync().miniProgram.appId;
                    } catch (error) {
                        this.failLogin('getAccountInfoSync', error && error.errMsg ? error.errMsg : '无法读取小程序 appId', '获取当前小程序信息失败，请重试');
                        return;
                    }
                    if (!appid || appid === 'touristappid') {
                        this.failLogin('appid', 'touristappid', '请绑定真实小程序 AppID 后再登录');
                        return;
                    }
                    this.exchangeCode(code, appid);
                },
                fail: (error) => {
                    this.failLogin('wx.login', error && error.errMsg ? error.errMsg : 'wx.login failed', '微信登录失败，请重试');
                },
            });
        },

        async exchangeCode(code, appid) {
            let result;
            try {
                result = await cloud.auth.signInWithWechat(code, appid);
            } catch (error) {
                this.failLogin('wechat-login-handler', error && error.message ? error.message : '微信登录失败，请重试', '微信登录失败，请重试');
                return;
            }
            if (this.alive === false) {
                return;
            }
            this.setData({ loggingIn: false });
            if (result && result.error) {
                this.setData({ error: result.error.message || '微信登录失败，请重试' });
                return;
            }
            this.setData({ error: '' });
            this.triggerEvent('signedin');
        },

        failLogin(stage, message, display) {
            console.error('[WorkBuddy Cloud] login failed', JSON.stringify({ stage, message }));
            if (this.alive === false) {
                return;
            }
            this.setData({ loggingIn: false, error: display });
        },
    },
});

// 用户隐私保护指引弹窗：对接微信隐私授权能力，并内置可读的隐私指引正文。
// 微信侧需在「公众平台 - 设置 - 服务内容声明 - 用户隐私保护指引」完成声明后，
// wx.getPrivacySetting / open-type="agreePrivacyAuthorization" 才会生效；未声明时仍可阅读本指引。

const GUIDE_VERSION = 'v1';

Component({
    data: {
        visible: false,
        contractName: '《用户隐私保护指引》',
        hasOfficialContract: false,
        guideVersion: GUIDE_VERSION,
    },

    lifetimes: {
        attached() {
            this.agreed = false;
            this.pendingPromise = null;
            this.pendingResolvers = [];
            this.privacyResolve = null;
            this.checkPrivacySetting();
            if (typeof wx !== 'undefined' && typeof wx.onNeedPrivacyAuthorization === 'function') {
                this.onNeedPrivacyAuthorization = (resolve) => {
                    this.privacyResolve = resolve;
                    this.setData({ visible: true });
                };
                wx.onNeedPrivacyAuthorization(this.onNeedPrivacyAuthorization);
            }
        },

        detached() {
            if (this.onNeedPrivacyAuthorization && typeof wx !== 'undefined' && typeof wx.offNeedPrivacyAuthorization === 'function') {
                wx.offNeedPrivacyAuthorization(this.onNeedPrivacyAuthorization);
            }
            this.settlePending(false);
        },
    },

    methods: {
        checkPrivacySetting() {
            if (typeof wx === 'undefined' || typeof wx.getPrivacySetting !== 'function') {
                return Promise.resolve(false);
            }
            return new Promise((resolve) => {
                wx.getPrivacySetting({
                    success: (res) => {
                        if (!res) {
                            resolve(false);
                            return;
                        }
                        this.setData({
                            hasOfficialContract: !!res.privacyContractName,
                            contractName: res.privacyContractName || '《用户隐私保护指引》',
                        });
                        resolve(!!res.needAuthorization);
                    },
                    fail: () => resolve(false),
                });
            });
        },

        // 调用微信登录、相册等隐私接口前先确认授权；已授权时直接通过
        ensureAgreed() {
            if (this.agreed) return Promise.resolve(true);
            if (this.pendingPromise) return this.pendingPromise;
            const self = this;
            this.pendingPromise = this.checkPrivacySetting().then(function (need) {
                self.pendingPromise = null;
                if (!need) {
                    self.agreed = true;
                    return true;
                }
                self.setData({ visible: true });
                return new Promise(function (resolve) {
                    self.pendingResolvers.push(resolve);
                });
            }, function () {
                self.pendingPromise = null;
                return false;
            });
            return this.pendingPromise;
        },

        openGuide() {
            this.setData({ visible: true });
        },

        openContract() {
            if (typeof wx === 'undefined') return;
            if (this.data.hasOfficialContract && typeof wx.openPrivacyContract === 'function') {
                wx.openPrivacyContract({
                    fail: () => wx.showToast({ title: '暂无法打开官方协议', icon: 'none' }),
                });
            } else {
                wx.showToast({ title: '请先在公众平台配置用户隐私保护指引', icon: 'none' });
            }
        },

        onAgree() {
            if (this.privacyResolve) {
                const resolve = this.privacyResolve;
                this.privacyResolve = null;
                resolve({ buttonId: 'agree-btn', event: 'agree' });
            }
            this.agreed = true;
            this.setData({ visible: false });
            this.settlePending(true);
            this.triggerEvent('agree');
        },

        onDisagree() {
            if (this.privacyResolve) {
                const resolve = this.privacyResolve;
                this.privacyResolve = null;
                resolve({ event: 'disagree' });
            }
            this.setData({ visible: false });
            this.settlePending(false);
            this.triggerEvent('disagree');
        },

        settlePending(value) {
            const resolvers = this.pendingResolvers || [];
            this.pendingResolvers = [];
            resolvers.forEach((resolve) => resolve(value));
        },

        noop() {},
    },
});

# 备赛2066 · 微信小程序

一款以减脂备赛为目标的原生微信小程序，记录和统计体重、饮食摄入、营养结构、力量/有氧训练与日常活动消耗，并提供连锁店菜品库、拍照估热量、器械拍照识图与 AI 活动换算。

UI 为深色荧光风格（参考 Keep 结构 + Nike Training Club 黑白荧光感）：页面底色 `#121316`、卡片 `#23262C`、次级卡片 `#1C1E23`、主文字 `#F5F5F0`、次要文字 `#A0A5AA`、强调色 `#C8FF36`（仅用于进度条、主按钮、选中态和关键数字），超标提醒 `#FF5C5C`。

## 功能

- **微信快捷登录 + 首次建档**：`wx.login` 换取身份，每个微信账号独立数据；建档填写身高、体重、年龄、性别、活动水平，自动计算 BMI / BMR
- **饮食记录**：罗森、芭比馒头、瑞幸、沙县及基础食材约 100 项菜品库；拍照估热量（支持一桌多菜、饮料 0 kcal、分量占比与共食人数折算）；今日饮食明细与营养建议
- **运动记录**：333 项器械库（含 AFTERWORK 曜练 120 项），42 张器械外形线稿；力量训练按「重量 kg × 次数 × 多组」记录，支持二次编辑；日历「夯」打卡；人体奶龙正背肌肉图按训练量着色；拍照找器械与 AI 日常活动换算（如洗车 2 小时）
- **体重与统计**：体重趋势、BMI / BMR、热量与三大营养素图表、今日总消耗与建议摄入
- **借鉴功能（2027-01-01）**：组间休息计时器（完成一组自动倒计时、结束震动）+ 每个动作显示上次数据并预填；部位恢复提示（按上次练的间隔给今日建议）；常用食物一键记 + 复制昨天一餐；统计页本周周报（近 7 天 vs 上周：训练/摄入/蛋白/体重）；保存时 PR 刷新庆祝弹窗 + 连续打卡天数与徽章（3/7/14/30/60/100 天）。计算在 `utils/insights.js`，不新增云表

### 消耗计算口径

```
今日总消耗 = 基础代谢 BMR + 当日训练消耗 + 当日日常活动净消耗
日常活动净消耗 = (MET - 1) × 体重kg × 时长小时
建议摄入 = 今日总消耗 - 450   （设 1500 / 1200 kcal 安全下限）
```

使用净消耗（减去 1 MET 静息代谢），避免与 BMR 重复计算。

## 技术栈与目录

原生微信小程序（WXML / WXSS / JS），无第三方 UI 组件库，主包约 1.04 MB（< 2 MB 限制）。

| 目录 / 文件 | 说明 |
|---|---|
| `app.json` / `app.js` / `app.wxss` | 页面注册、全局深色荧光 Design Token 与通用组件样式 |
| `custom-tab-bar/` | 自定义底部 Tab，荧光绿胶囊滑动过渡 |
| `pages/index/` | 今日概览、摄入进度、三大营养素、快捷入口 |
| `pages/food/` | 饮食记录、菜品库、拍照识别、今日明细 |
| `pages/workout/` | 运动记录、器械库索引、力量多组、人体部位图、日历 |
| `pages/weight/`、`pages/stats/` | 体重趋势与统计图表 |
| `components/` | 登录面板、首次建档 |
| `utils/cloud.js` | WorkBuddy Cloud SDK 初始化 |
| `utils/data.js` | 云表访问封装、档案计算与设置读写 |
| `utils/activity.js` | 当日消耗统一口径 |
| `utils/foods.js` | 连锁店菜品库 |
| `utils/equipment.js` / `equipment-ai.js` | 器械库、索引、图标映射与拍照识图 |
| `utils/estimate.js` / `photo-portion.js` | 拍照估热量与分量折算 |
| `utils/activity-ai.js` | 自然语言活动 → MET 换算 |
| `assets/equip/` | 42 张器械外形线稿 PNG |

## 本地运行

1. 用 **微信开发者工具** 导入本目录（已绑定正式 AppID `wx80491a2be2e13522`，项目名 `beisai2066`）
2. 安装云 SDK 依赖并构建 npm：`npm install` → 开发者工具「工具 → 构建 npm」
3. 在微信公众平台「开发管理 → 开发设置 → 服务器域名」的 `request` 合法域名中加入 `https://mp-api.app.workbuddy.host`
4. 在 WorkBuddy 云服务中绑定小程序 AppID 与登录方式，否则 `wx.login` 无法换取用户身份

## 云端数据表

使用 WorkBuddy Cloud + RLS 按账号隔离，所有表均含 `owner_id TEXT NOT NULL DEFAULT auth.uid()`，策略为 `USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid())`：

`weight_logs`、`meal_logs`、`user_settings`、`custom_foods`、`workout_logs`、`activity_logs`

拍照识图与 AI 活动换算调用云端视觉/文本模型，优先 `hy4.1-flash`，按次消耗模型请求；模型不可用时活动换算自动降级到本地 MET 词典。

## 隐私与数据管理

- 登录前展示《用户隐私保护指引》，对接 `wx.getPrivacySetting` / `wx.onNeedPrivacyAuthorization` 与 `open-type="agreePrivacyAuthorization"`；上线前需在公众平台「设置 → 服务内容声明 → 用户隐私保护指引」完成声明
- 「统计」页提供「用户隐私保护指引」「导出我的数据」「删除全部数据」：导出覆盖全部 6 张云表的 JSON 文件（可转发保存或复制文本），删除需两次确认并输入「删除」，逐表删除后复查为空
- 依赖版本已钉死在 `package.json` / `package-lock.json`（`@tencent-ai/workbuddy-cloud-sdk` 固定为 `0.1.4-dev.7a7e653.202612091055`），避免 `dev` 浮动标签导致构建漂移

## 校验与发布

- 静态校验：`npm run validate`（检查 JS / JSON / WXML / WXSS 语法、页面与组件引用、深色主题、依赖钉死、密钥扫描与主包体积）
- 单元测试：`npm test`（内存云表模拟，覆盖消耗计算、数据访问、导出/删除与隐私授权流程）
- 组件检查：`npx --yes mp-lens lint`
- 正式发布：微信开发者工具「上传」→ 公众平台「版本管理」→ 提交审核 → 备案与审核均通过后点「发布」
- ⚠️ 切换为正式 AppID 后，不再通过 WorkBuddy 应用卡「分享 → 更新」发布；代码改动需重新上传并提交审核

## 多端协作

```bash
git clone https://github.com/97-00-25/-.git fitness-tracker
cd fitness-tracker
```

提交更新：`git add . && git commit -m "说明" && git push`（若网络代理拦截 Git 推送，可在 GitHub 网页端直接上传变更文件）。

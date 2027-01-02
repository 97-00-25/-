// 常见健身器械与运动项目库，MET 取《身体活动代谢当量总汇》常见区间参考值
// 估算热量 = MET × 体重(kg) × 时长(小时)
// strength=true 的项目按「重量 kg × 次数 × 多组」记录，其余按时长记录
// 每条格式：[名称, MET, 别名/俗称/英文（可选，空格分隔）]

const INITIALS = require('./initials');

const MUSCLES = [
    { key: 'chest', label: '胸', overlay: '/assets/body/muscle_chest_2.png' },
    { key: 'shoulders', label: '肩', overlay: '/assets/body/muscle_shoulders_2.png' },
    { key: 'biceps', label: '肱二头', overlay: '/assets/body/muscle_biceps_2.png' },
    { key: 'triceps', label: '肱三头', overlay: '/assets/body/muscle_triceps_2.png' },
    { key: 'back', label: '背', overlay: '/assets/body/muscle_back_2.png' },
    { key: 'core', label: '核心', overlay: '/assets/body/muscle_core_2.png' },
    { key: 'glutes', label: '臀', overlay: '/assets/body/muscle_glutes_2.png' },
    { key: 'quads', label: '股四头', overlay: '/assets/body/muscle_quads_2.png' },
    { key: 'hamstrings', label: '腘绳肌', overlay: '/assets/body/muscle_hamstrings_2.png' },
    { key: 'calves', label: '小腿', overlay: '/assets/body/muscle_calves_2.png' },
];

function muscleOverlay(key, level) {
    const lv = Math.max(1, Math.min(3, Number(level) || 1));
    return '/assets/body/muscle_' + key + '_' + lv + '.png';
}

// 3D 奶龙肌肉图可点选部位热区（百分比坐标，对应 960×480 双视图底图；左正面、右背面）
// 重叠区域中靠后的热区优先命中（核心 > 小腿 > 腘绳 > 臀 > 股四头 > 胸 > 手臂 > 背）
const MUSCLE_HOTSPOTS = [
    { key: 'back_b', muscle: 'back', left: 66.1, top: 15.6, width: 17.7, height: 35.4 },
    { key: 'back_f', muscle: 'back', left: 18.3, top: 17.1, width: 10.0, height: 7.9 },
    { key: 'shoulders_fl', muscle: 'shoulders', left: 14.4, top: 20.6, width: 4.7, height: 11.0 },
    { key: 'shoulders_fr', muscle: 'shoulders', left: 29.1, top: 20.6, width: 5.0, height: 11.0 },
    { key: 'shoulders_bl', muscle: 'shoulders', left: 62.0, top: 21.9, width: 5.2, height: 14.6 },
    { key: 'shoulders_br', muscle: 'shoulders', left: 82.8, top: 21.9, width: 5.2, height: 14.6 },
    { key: 'triceps_fl', muscle: 'triceps', left: 12.4, top: 31.5, width: 3.3, height: 11.5 },
    { key: 'triceps_fr', muscle: 'triceps', left: 31.9, top: 31.5, width: 3.2, height: 11.5 },
    { key: 'triceps_bl', muscle: 'triceps', left: 61.5, top: 32.3, width: 4.2, height: 16.7 },
    { key: 'triceps_br', muscle: 'triceps', left: 84.4, top: 32.3, width: 4.2, height: 16.7 },
    { key: 'biceps_l', muscle: 'biceps', left: 13.5, top: 31.3, width: 4.4, height: 11.5 },
    { key: 'biceps_r', muscle: 'biceps', left: 29.4, top: 31.3, width: 4.5, height: 11.5 },
    { key: 'chest_l', muscle: 'chest', left: 18.0, top: 24.2, width: 5.0, height: 9.8 },
    { key: 'chest_r', muscle: 'chest', left: 23.3, top: 24.2, width: 5.0, height: 9.8 },
    { key: 'quads_l', muscle: 'quads', left: 15.9, top: 50.6, width: 6.7, height: 21.5 },
    { key: 'quads_r', muscle: 'quads', left: 23.9, top: 50.6, width: 6.9, height: 21.5 },
    { key: 'glutes_fl', muscle: 'glutes', left: 15.9, top: 48.5, width: 4.1, height: 9.6 },
    { key: 'glutes_fr', muscle: 'glutes', left: 26.6, top: 48.5, width: 4.1, height: 9.6 },
    { key: 'glutes_b', muscle: 'glutes', left: 67.7, top: 47.9, width: 14.6, height: 13.5 },
    { key: 'hamstrings_l', muscle: 'hamstrings', left: 17.8, top: 57.7, width: 4.8, height: 15.2 },
    { key: 'hamstrings_r', muscle: 'hamstrings', left: 23.9, top: 57.7, width: 4.9, height: 15.2 },
    { key: 'hamstrings_b', muscle: 'hamstrings', left: 66.7, top: 60.4, width: 16.7, height: 17.7 },
    { key: 'calves_l', muscle: 'calves', left: 16.6, top: 73.1, width: 6.3, height: 14.4 },
    { key: 'calves_r', muscle: 'calves', left: 25.3, top: 73.1, width: 6.3, height: 14.4 },
    { key: 'calves_bl', muscle: 'calves', left: 66.7, top: 78.1, width: 6.8, height: 14.6 },
    { key: 'calves_br', muscle: 'calves', left: 76.6, top: 78.1, width: 6.8, height: 14.6 },
    { key: 'core', muscle: 'core', left: 18.8, top: 34.8, width: 8.9, height: 16.0 },
];

// 单视图放大展示：把 960×480 双视图热区换算到某个正面/背面视图的 0–100% 局部坐标
// 同时轻微外扩触控区，降低手指点错相邻部位的概率
function hotspotsForView(view) {
    const isBack = view === 'back';
    const labels = {};
    MUSCLES.forEach(function (m) { labels[m.key] = m.label; });
    const pad = 0.5; // 四周各外扩 0.5%（约 2–3rpx），兼顾容错与不误触相邻部位
    return MUSCLE_HOTSPOTS
        .filter(function (s) { return isBack ? s.left >= 50 : s.left < 50; })
        .map(function (s) {
            const left = (isBack ? (s.left - 50) * 2 : s.left * 2) - pad;
            const width = s.width * 2 + pad * 2;
            return {
                key: s.key,
                muscle: s.muscle,
                label: labels[s.muscle] || s.muscle,
                left: Math.max(0, Math.round(left * 100) / 100),
                top: Math.max(0, Math.round((s.top - pad) * 100) / 100),
                width: Math.round(width * 100) / 100,
                height: Math.round((s.height + pad * 2) * 100) / 100,
            };
        });
}

// 按器械/动作名称关键词匹配训练肌群，按顺序优先命中
const MUSCLE_RULES = [
    { keys: ['calves'], re: /提踵|小腿/ },
    { keys: ['quads', 'hamstrings'], re: /腿伸展.*后屈|腿屈伸.*后屈|伸展\/后屈/ },
    { keys: ['quads'], re: /腿屈伸|腿伸展|靠墙静蹲|西西蹲|腿伸展机/ },
    { keys: ['hamstrings'], re: /腿弯举|后屈|北欧腿弯举|丹麦腿弯举/ },
    { keys: ['glutes', 'hamstrings'], re: /髋伸展|反向哈克|绳索深蹲|钟摆式后蹬|后蹬|臀冲|臀腿哈克|臀推按压/ },
    { keys: ['glutes', 'quads'], re: /3D.*髋外展|多角度髋外展|臀腿深蹲|臀腿箭步|腰带深蹲|钟摆深蹲|臀机深蹲|相扑/ },
    { keys: ['shoulders', 'chest', 'back'], re: /后三角肌.*夹胸|蝴蝶夹胸/ },
    { keys: ['shoulders', 'back'], re: /后三角肌|后束|耸肩|肩膊提升/ },
    { keys: ['glutes'], re: /臀推|臀桥|髋外展|髋内收|臀大肌|摆腿臀|蚌式|侧卧抬腿|臀中肌|跪姿臀|绳索后踢|绳索后拉/ },
    { keys: ['quads', 'glutes'], re: /腿举|蹬腿|倒蹬|哈克深蹲|深蹲架|徒手深蹲|分腿蹲|箭步蹲|跳箱|史密斯深蹲|史密斯箭步|高脚杯深蹲|侧弓步|后撤步|台阶上步|前蹲|箱式深蹲|相扑深蹲/ },
    { keys: ['core'], re: /卷腹|腹肌|罗马椅|健腹|平板支撑|核心|仰卧板|普拉提|瑜伽|死虫|鸟狗|俄罗斯转体|悬垂举腿|转腰|抗旋转|抬腿|猫牛|下犬|婴儿式|束角式|前屈|绳索转体|绳索伐木|侧屈|髋屈曲/ },
    { keys: ['back', 'glutes'], re: /直臂下压|反向挺身|超人式|山羊挺身|下背伸展|背伸/ },
    { keys: ['back', 'glutes', 'hamstrings'], re: /硬拉|单腿硬拉|罗马尼亚硬拉|早安式/ },
    { keys: ['back', 'biceps'], re: /高位下拉|划船|引体|大飞鸟|单臂绳索|绳索训练器|拉杆|低位拉力/ },
    { keys: ['chest', 'triceps', 'shoulders'], re: /史密斯卧推/ },
    { keys: ['shoulders'], re: /史密斯肩推|肩推|推举|侧平举|前平举|直立划船|面拉|反向飞鸟|俯身飞鸟|肩外旋|肩内旋|颈部|阿诺德/ },
    { keys: ['biceps'], re: /二头弯举|哑铃弯举|锤式弯举|牧师凳|杠铃弯举|弯举架|绳索弯举|腕弯举|集中弯举|交替弯举|曲杆弯举|十字弯举|反握.*弯举/ },
    { keys: ['triceps'], re: /三头下压|绳索下压|臂屈伸|过顶臂屈伸|窄距卧推|窄距哑铃卧推|双杠|碎颅者/ },
    { keys: ['chest', 'triceps', 'shoulders'], re: /推胸|卧推|夹胸|上斜|蝴蝶机|俯卧撑|哑铃凳|俯身飞鸟|哑铃飞鸟/ },
    { keys: ['chest', 'back', 'quads', 'glutes', 'core'], re: /力量举三项|奥林匹克举重|抓举|高翻|土耳其起立|HYROX|CrossFit|综合体能/ },
];

const STRENGTH_CATEGORIES = ['力量器械', '自由重量', 'AFTERWORK 曜练'];

// 已有个别条目的常用别名补充（搜索时同时匹配名称与别名）
const EXTRA_ALIASES = {
    '爬楼机 / 楼梯机': '楼梯机 爬楼梯机 stairmaster',
    '跑步机 · 爬坡走': '爬坡走 爬坡',
    '划船机（Concept2）': 'Concept2 划船测功仪 风阻划船',
    '坐姿推胸机': '推胸机 胸推 蝴蝶机推胸',
    '高位下拉器': '下拉器 高位下拉 背阔肌下拉',
    '坐姿划船机': '坐姿划船 划船',
    'T 杠划船机': 'T杠划船 T杆划船',
    '腿举机（45° / 倒蹬）': '倒蹬机 45度腿举 倒蹬',
    '哈克深蹲机': '哈克机 哈克深蹲',
    '腿弯举机（坐姿 / 俯卧）': '腿弯举 腘绳肌弯举',
    '坐姿提踵机': '提踵机 小腿训练机',
    '罗马椅（背伸 / 卷腹）': '山羊挺身 背伸 罗马椅挺身',
    '硬拉机 / 框架机': '硬拉 框架机 史密斯硬拉',
    '史密斯机': '史密斯架 史密斯深蹲 Smith',
    '龙门架（小飞鸟 / 绳索）': '龙门架 小飞鸟 绳索夹胸 绳索飞鸟',
    '引体向上辅助机': '助力引体 引体向上',
    '坐姿肩外旋机': '肩外旋 旋转肌',
    '深蹲架 /  Smith 架': '深蹲架 史密斯架 深蹲',
    '卧推架': '卧推凳 平板卧推架',
    '牛角包 / 保加利亚包': '保加利亚包 牛角包 沙袋包 Bulgarian Bag',
    '壶铃摆荡': '壶铃摇摆 Kettlebell Swing',
    '箭步蹲': '弓步蹲 分腿蹲 Lunge',
    '臀桥': '顶髋 臀桥 Glute Bridge',
    '俯卧撑': '掌上压 Push Up',
    '平板支撑': '平板 Plank',
    '卷腹 / 仰卧起坐': '仰卧起坐 卷腹',
    '开合跳': '跳跳 Jumping Jack',
    '跳绳': '跳绳 Jump Rope',
    '单杠（引体向上）': '引体向上 单杠 Pull Up',
    '双杠（臂屈伸）': '双杠臂屈伸 Dip',
    '战绳（Battle Rope）': '战绳 大绳 Battle Rope',
};

// AFTERWORK 曜练门店常见器械（复用库内条目，按「AFTERWORK 曜练」分类一键筛选，不产生重复条目）
const AFTERWORK_GYM = 'AFTERWORK 曜练';
const AFTERWORK_KNOWN = [
    '爬楼机 / 楼梯机', '跑步机 · 跑步', '跑步机 · 爬坡走', '椭圆机', '划船机（Concept2）',
    '动感单车 · 高强度', '健身车（卧式 / 立式）', '坐姿推胸机', '上斜推胸机', '蝴蝶机夹胸',
    '高位下拉器', '坐姿划船机', 'T 杠划船机', '肩推机（坐姿）', '侧平举机', '反向飞鸟机',
    '二头弯举机', '三头下压机', '腿举机（45° / 倒蹬）', '哈克深蹲机', '腿屈伸机',
    '腿弯举机（坐姿 / 俯卧）', '坐姿提踵机', '站姿提踵机', '髋外展机', '髋内收机',
    '卷腹机 / 腹肌训练器', '罗马椅（背伸 / 卷腹）', '硬拉机 / 框架机', '史密斯机',
    '龙门架（小飞鸟 / 绳索）', '引体向上辅助机', '坐姿肩外旋机', '哑铃', '哑铃凳（卧推 / 上斜）',
    '杠铃', '卧推架', '深蹲架 /  Smith 架', '绳索面拉器', '绳索下压器', '悬垂举腿架',
    '臀推机 / 臀桥机', '反向挺身机 / 山羊挺身', 'TRX 悬挂带', '战绳（Battle Rope）', '药球',
    '拉伸 / 放松',
    '跑步机 · 快走', '跑步机 · 慢跑', '跑步机 · 间歇跑', '风阻单车（Assault Bike）',
    '滑雪机（SkiErg）', '登山机 / 攀爬机', '迷你踏步机', '划船测功仪', '摇臂机 / 上肢交叉训练机',
    '上斜推胸机', '蝴蝶机夹胸', 'T 杠划船机', '侧平举机', '反向飞鸟机', '二头弯举机', '三头下压机',
    '臂屈伸机', '腿屈伸机', '坐姿提踵机', '站姿提踵机', '髋外展机', '髋内收机',
    '卷腹机 / 腹肌训练器', '双杠臂屈伸辅助机', '助力引体向上机', '坐姿肩外旋机',
    '颈部训练机', '负重腰带训练机', '组合多功能训练器', '拉力器（大飞鸟）', '单臂绳索训练器',
    '直臂下压机', '悬垂举腿架', '哑铃凳（卧推 / 上斜）', '杠铃', '硬拉台', '奥林匹克举重台',
    '奥杆 / 曲杆', '杠铃片', '壶铃', '跳箱（Plyo Box）', '波速球（BOSU）', '健身球 / 平衡球',
    '拉力绳 / 弹力带', '敏捷梯', '泡沫轴 / 筋膜放松', '负重背心', '农夫行走', 'HIIT 高强度间歇训练',
];

// AFTERWORK 常见品牌/英文叫法补充到既有条目别名，方便拍照或搜索命中
const AFTERWORK_ALIASES = {
    '爬楼机 / 楼梯机': 'Matrix 乔山爬楼机 必确爬楼机 Stair Climber AFTERWORK',
    '跑步机 · 跑步': 'Matrix 乔山跑步机 必确跑步机 Treadmill AFTERWORK',
    '跑步机 · 爬坡走': 'Matrix 爬坡走 Incline Walk AFTERWORK',
    '椭圆机': 'Matrix 乔山椭圆机 必确椭圆机 Elliptical AFTERWORK',
    '划船机（Concept2）': 'Matrix 划船机 必确划船机 Rower AFTERWORK',
    '动感单车 · 高强度': 'AFTERWORK 动感单车 Spin Bike',
    '坐姿推胸机': 'Matrix 乔山推胸机 必确推胸机 Chest Press AFTERWORK',
    '高位下拉器': 'Matrix 乔山高位下拉 必确高位下拉 Lat Pulldown AFTERWORK',
    '坐姿划船机': 'Matrix 乔山坐姿划船 Seated Row AFTERWORK',
    '腿举机（45° / 倒蹬）': '蹬腿训练器 倒蹬机 Matrix 乔山倒蹬 AFTERWORK',
    '哈克深蹲机': '哈克机 Matrix 乔山哈克 AFTERWORK',
    '史密斯机': '史密斯塔 Matrix 乔山史密斯 AFTERWORK',
    '龙门架（小飞鸟 / 绳索）': '大飞鸟 Matrix 乔山龙门架 Cable Crossover AFTERWORK',
    '哑铃': '哑铃套装 2-50kg 自由重量区 AFTERWORK',
    '哑铃凳（卧推 / 上斜）': '可调哑铃凳 AFTERWORK',
    '深蹲架 /  Smith 架': '力量举架 瑞利达深蹲架 AFTERWORK',
    '臀推机 / 臀桥机': 'Glutebuilder 挂片臀推 AFTERWORK',
};
Object.keys(AFTERWORK_ALIASES).forEach(function (name) {
    EXTRA_ALIASES[name] = ((EXTRA_ALIASES[name] || '') + ' ' + AFTERWORK_ALIASES[name]).trim();
});

const GROUPS = [
    {
        category: AFTERWORK_GYM,
        items: [
            // PRECOR 必确 Glutebuilder / Vitality 挂片与插片系列
            ['Glutebuilder 双方位45度髋伸展训练器', 5.5, '必确 Precor Glutebuilder 挂片 45度髋伸展 髋伸 臀腿'],
            ['Glutebuilder 挂片式臀推机', 5.5, 'Precor Glutebuilder 挂片臀推 臀冲 挂片臀桥'],
            ['Vitality 活力插片后三角肌 / 蝴蝶夹胸训练器', 5.0, '必确 Precor Vitality 插片 后束 夹胸 反向飞鸟'],
            ['Vitality 活力插片上斜拉杆划船训练器', 5.0, '必确 Precor Vitality 插片 上斜拉杆 划船 拉背'],
            ['Vitality 活力插片腿伸展 / 后屈训练器', 5.0, '必确 Precor Vitality 插片 腿屈伸 腿弯举 后屈'],
            ['多功能硬拉训练器', 6.0, '硬拉机 挂片硬拉 硬拉框架 Deadlift'],
            ['反握高位下拉', 5.0, '反握下拉 窄握高位下拉 Underhand Pulldown'],
            ['蹬腿训练器 / 倒蹬机', 5.5, '45度蹬腿 倒蹬 腿举 Leg Press'],
            ['反向哈克深蹲机', 6.0, '反向哈克 哈克机 后侧链 Reverse Hack Squat'],
            ['挂片式卧推凳（平板 / 上斜）', 6.0, '挂片卧推 平板卧推 上斜卧推 Plate Loaded Bench'],
            ['挂片式仰卧飞鸟训练器', 5.5, '挂片飞鸟 仰卧夹胸 Plate Loaded Chest Fly'],
            ['挂片式肩推机', 5.5, '挂片肩推 坐姿推举 Plate Loaded Shoulder Press'],
            ['绳索深蹲器', 5.5, '绳索深蹲 腰带深蹲 Cable Squat'],
            ['龙门架 / 大飞鸟（双滑轮）', 5.0, '大飞鸟 双滑轮 绳索夹胸 Cable Crossover'],
            ['拉伸训练器（Stretch Trainer）', 2.3, '拉伸机 舒展 Stretch Trainer'],
            ['自由臀推架', 5.5, '臀推架 杠铃臀推 Hip Thrust Rack'],
            // GluteBuilder / Precor 完整臀腿产品线（插片 + 挂片 + Leg Series + Performance Line）
            ['Glutebuilder 钟摆式后蹬训练器', 5.5, '必确 挂片 插片 钟摆后蹬 后踢腿 Pendulum Kickback'],
            ['Glutebuilder 跪姿臀冲训练器', 5.5, '必确 跪姿臀冲 臀隔离 Kneeling Glute Isolator'],
            ['Glutebuilder 3D 多角度髋外展训练器', 5.0, '必确 3D外展 多角度髋外展 臀中肌 3D Multi Abductor'],
            ['Glutebuilder 史密斯臀推训练器', 5.5, '必确 臀推 elite 挂片臀桥 Hip Thrust Elite'],
            ['Glutebuilder 臀腿深蹲机', 6.0, '必确 挂片 臀深蹲 Glute Squat'],
            ['Glutebuilder 硬拉 / 保加利亚蹲训练器', 6.0, '必确 硬拉 保加利亚分腿蹲 Deadlift Bulgarian Squat Pro'],
            ['Glutebuilder 钟摆深蹲机', 6.0, '必确 挂片 钟摆深蹲 Pendulum Squat Pro'],
            ['Glutebuilder 腰带深蹲 / 上台阶训练器', 6.0, '必确 腰带深蹲 上台阶 Belt Squat Step Up'],
            ['Glutebuilder 臀推按压机', 5.5, '必确 挂片 髋按压 Glute Press'],
            ['Glutebuilder 臀腿箭步蹲机', 6.0, '必确 挂片 箭步蹲 Glute Lunge'],
            ['Glutebuilder 腿屈伸训练器', 5.0, '必确 挂片 腿伸展 Leg Extension Pro'],
            ['Glutebuilder 训练凳 / 深蹲架', 5.5, '必确 臀腿训练凳 深蹲架 Bench Squat Rack'],
            ['Glutebuilder 保加利亚西西深蹲滚筒', 5.0, '必确 西西深蹲 保加利亚 Sissy Squat Roller'],
            // 场馆高端有氧 / 品牌专属器械
            ['Precor AMT 多功能体适一体机', 7.0, '必确 AMT 自适应运动机 Adaptive Motion Trainer'],
            ['Precor EFX 椭圆训练机', 5.0, '必确 EFX 椭圆机 Crossramp'],
            ['Precor 踏步登山机', 9.0, '必确 爬楼机 台阶器 Stair Climber'],
            ['Precor Queenax 功能训练架', 6.0, '必确 综合功能训练架 Queenax'],
            ['MATRIX 乔山爬梯机', 9.0, '乔山 Matrix 楼梯机 爬楼机 ClimbMill'],
            ['MATRIX 乔山 UBC 上肢训练健身车', 5.0, '乔山 Matrix 上肢车 UBC Upper Body Cycle'],
            ['MATRIX 乔山 VERSA 双轴坐姿划船', 5.0, '乔山 Matrix VERSA 双轴划船'],
            ['MATRIX 乔山 VERSA 双轴推胸', 5.5, '乔山 Matrix VERSA 双轴推胸'],
            ['瑞利达 Realleader 挂片式腿举机', 5.5, '瑞利达 倒蹬 挂片腿举'],
            ['瑞利达 Realleader 多功能训练架', 6.0, '瑞利达 综合架 力量架'],
            ['BOOTY BUILDER 臀推训练器', 5.5, 'Booty Builder 翘臀机 臀推机'],
            ['NAUTILUS 诺迪拉斯坐姿推胸机', 5.5, '诺迪拉斯 Nautilus 推胸'],
        ],
    },
    {
        category: '有氧器械',
        items: [
            ['爬楼机 / 楼梯机', 9.0],
            ['跑步机 · 快走', 4.3],
            ['跑步机 · 爬坡走', 6.0],
            ['跑步机 · 慢跑', 7.0],
            ['跑步机 · 跑步', 9.8],
            ['跑步机 · 间歇跑', 11.0],
            ['椭圆机', 5.0],
            ['动感单车 · 中强度', 7.5],
            ['动感单车 · 高强度', 10.5],
            ['健身车（卧式 / 立式）', 5.5],
            ['风阻单车（Assault Bike）', 8.5],
            ['划船机（Concept2）', 7.0],
            ['滑雪机（SkiErg）', 7.5],
            ['登山机 / 攀爬机', 8.0],
            ['走步机', 3.8],
            ['太空漫步机', 3.5],
            ['迷你踏步机', 4.0],
            ['蹦床 / 弹跳床', 4.5],
            ['空中漫步机', 3.5],
            ['划船测功仪', 7.5],
            ['摇臂机 / 上肢交叉训练机', 5.0],
            ['爬绳机', 8.0],
            ['曲面无动力跑步机', 9.0, '无动力跑步机 弧形跑步机 Woodway Assault Runner'],
            ['水阻划船器', 7.0, '水阻划船机 Water Rower'],
            ['风阻划船机（Assault Rower）', 7.5, '风阻划船 Assault AirRower'],
            ['手脚复合健身车', 6.0, '手脚并用健身车 上下肢复合车'],
            ['台阶器 / 踏步登山机', 8.5, '踏步机 台阶器 Stepper'],
            ['椭圆机（斜坡可调）', 5.5, 'CrossRamp 斜坡椭圆机'],
            ['室内骑行车（Spinner）', 9.0, 'Spinning 动感单车 花式单车'],
        ],
    },
    {
        category: '力量器械',
        items: [
            ['坐姿推胸机', 5.5],
            ['上斜推胸机', 5.5],
            ['蝴蝶机夹胸', 5.0],
            ['高位下拉器', 5.0],
            ['坐姿划船机', 5.0],
            ['T 杠划船机', 5.5],
            ['肩推机（坐姿）', 5.0],
            ['侧平举机', 5.0],
            ['反向飞鸟机', 5.0],
            ['二头弯举机', 4.5],
            ['三头下压机', 4.5],
            ['臂屈伸机', 4.5],
            ['腿举机（45° / 倒蹬）', 5.5],
            ['哈克深蹲机', 6.0],
            ['腿屈伸机', 5.0],
            ['腿弯举机（坐姿 / 俯卧）', 5.0],
            ['坐姿提踵机', 4.0],
            ['站姿提踵机', 4.5],
            ['髋外展机', 4.0],
            ['髋内收机', 4.0],
            ['卷腹机 / 腹肌训练器', 4.5],
            ['罗马椅（背伸 / 卷腹）', 4.5],
            ['硬拉机 / 框架机', 6.0],
            ['史密斯机', 5.5],
            ['龙门架（小飞鸟 / 绳索）', 5.0],
            ['龙门架双滑轮', 5.0],
            ['引体向上辅助机', 5.0],
            ['双杠臂屈伸辅助机', 5.0],
            ['助力引体向上机', 5.0],
            ['坐姿肩外旋机', 4.0],
            ['颈部训练机', 3.5],
            ['负重腰带训练机', 5.0],
            ['组合多功能训练器', 5.0],
            ['拉力器（大飞鸟）', 5.0],
            ['单臂绳索训练器', 5.0],
            ['臀推机 / 臀桥机', 5.5, '臀推 臀桥机 髋伸展 Hip Thrust'],
            ['反向挺身机 / 山羊挺身', 4.5, '背伸机 山羊挺身 反向挺身 45度挺身'],
            ['坐姿哑铃推举架', 5.0, '哑铃推肩 坐姿推举 推举架'],
            ['绳索面拉器', 4.5, '面拉 绳索面拉 三角肌后束 Face Pull'],
            ['绳索下压器', 4.5, '三头下压 绳索下压 压三头'],
            ['直臂下压机', 4.5, '直臂下压 背阔肌下压 Straight Arm Pulldown'],
            ['悬垂举腿架', 4.5, '悬垂举腿 举腿架 腹肌悬吊 Hanging Leg Raise'],
            // 商业健身房固定器械补充（力美健 / Precor Resolute / MATRIX VERSA / Atlantis）
            ['双轴坐式划船训练机', 5.0, '双轴划船 坐式划船 乔山 VERSA'],
            ['双轴高拉训练机', 5.0, '双轴高拉 高位下拉 乔山 VERSA'],
            ['双轴推胸训练机', 5.5, '双轴推胸 坐式推胸 乔山 VERSA'],
            ['双轴推肩训练机', 5.0, '双轴推肩 肩推 乔山 VERSA'],
            ['肩膊提升训练机', 4.0, '耸肩机 斜方肌训练机 Shoulder Shrug'],
            ['摆腿臀部训练机', 5.0, '摆腿机 臀部外展 臀大肌训练机'],
            ['转腰训练机', 4.0, '旋转训练器 腹斜肌 Torso Rotation'],
            ['下背伸展训练机', 4.0, '腰背训练机 下背机 Lower Back Extension'],
            ['腹部前屈训练机', 4.5, '腹肌前屈 Abdominal Crunch'],
            ['挂片式高位下拉', 5.0, '挂片下拉 挂片高拉 Plate Loaded Pulldown'],
            ['挂片式坐姿划船', 5.0, '挂片划船 Plate Loaded Row'],
            ['单腿腿举机', 5.5, '单边腿举 单腿倒蹬 Unilateral Leg Press'],
            ['挂片式胸推机', 5.5, '挂片推胸 挂片卧推 Plate Loaded Chest Press'],
            ['挂片式二头弯举机', 4.5, '挂片弯举 Plate Loaded Bicep Curl'],
            ['胸托式划船机', 5.0, '胸靠划船 俯身胸托划船 Chest Supported Row'],
            ['牧师凳弯举机', 4.5, '牧师凳 二头肌训练架 Preacher Curl'],
            ['髋屈肌训练机', 4.0, '髂腰肌训练机 Hip Flexor'],
            ['臀中肌训练机', 4.0, '侧卧髋外展 臀中肌 Glute Medius'],
            ['坐姿低位拉力训练机', 5.0, '低位下拉 低拉训练器 Low Pulldown'],
            ['三方位综合训练器', 5.0, '三方位训练器 多功能综合站 Multi Station'],
            ['多功能 5 连训练架', 5.5, '5连训练架 综合力量架'],
            ['倒蹬训练架（挂片）', 5.5, '挂片倒蹬 45度倒蹬架'],
            ['可调节腹肌板', 4.0, '可调腹肌板 仰卧起坐板 Ab Board'],
            ['哑铃托架 / 牧师凳', 4.5, '弯举凳 哑铃托架 Preacher Bench'],
            // 动作变式补齐：龙门架/固定器械的握法、握距、角度、单双侧变式（action 标记不进拍照识别闭集）
            ['宽握高位下拉', 5.0, '宽距下拉 宽握下拉 Wide Grip Lat Pulldown', 'action'],
            ['窄握高位下拉', 5.0, '窄距下拉 窄握下拉 Close Grip Lat Pulldown', 'action'],
            ['对握高位下拉', 5.0, '中立握下拉 对握下拉 Neutral Grip Pulldown', 'action'],
            ['V把高位下拉', 5.0, 'V型把下拉 三角把下拉', 'action'],
            ['单臂高位下拉', 5.0, '单侧下拉 One Arm Lat Pulldown', 'action'],
            ['跪姿高位下拉', 5.0, '跪姿下拉 Kneeling Lat Pulldown', 'action'],
            ['宽握坐姿划船', 5.0, '宽距划船 Wide Grip Seated Row', 'action'],
            ['窄握坐姿划船', 5.0, '窄距划船 V把划船 Close Grip Row', 'action'],
            ['对握坐姿划船', 5.0, '对握划船 中立握划船', 'action'],
            ['反握坐姿划船', 5.0, '反握划船 Underhand Row', 'action'],
            ['单臂绳索划船', 5.0, '单侧绳索划船 One Arm Cable Row', 'action'],
            ['站姿绳索划船', 5.0, '站姿划船 Standing Cable Row', 'action'],
            ['胸托绳索划船', 5.0, '胸靠绳索划船 Chest Supported Cable Row', 'action'],
            ['低位绳索划船', 5.0, '低位划船 Low Cable Row', 'action'],
            ['单臂直臂下压', 4.5, '单侧直臂下拉 One Arm Straight Arm Pulldown', 'action'],
            ['高位绳索夹胸', 5.0, '高位夹胸 上斜夹胸 High to Low Cable Fly', 'action'],
            ['中位绳索夹胸', 5.0, '中位夹胸 绳索飞鸟 Cable Fly', 'action'],
            ['低位绳索夹胸', 5.0, '低位夹胸 下斜夹胸 Low to High Cable Fly', 'action'],
            ['单臂绳索夹胸', 5.0, '单侧夹胸 One Arm Cable Fly', 'action'],
            ['绳索推胸', 5.5, '站姿绳索推胸 Cable Chest Press', 'action'],
            ['单臂绳索推胸', 5.0, '单侧推胸 One Arm Cable Press', 'action'],
            ['下斜推胸机', 5.5, '下斜胸推 Decline Chest Press', 'action'],
            ['单臂推胸机', 5.0, '单侧推胸机', 'action'],
            ['绳索侧平举', 4.5, '绳索侧举 Cable Lateral Raise', 'action'],
            ['单臂绳索侧平举', 4.5, '单侧侧平举', 'action'],
            ['绳索前平举', 4.5, '绳索前举 Cable Front Raise', 'action'],
            ['绳索直立划船', 5.0, '直立提拉 Cable Upright Row', 'action'],
            ['绳索反向飞鸟', 4.5, '绳索后束飞鸟 Cable Rear Delt Fly', 'action'],
            ['交叉绳索反向飞鸟', 4.5, '交叉后束飞鸟 Cross Cable Reverse Fly', 'action'],
            ['绳索肩外旋', 3.5, '肩袖外旋 Cable External Rotation', 'action'],
            ['绳索肩内旋', 3.5, '肩袖内旋 Cable Internal Rotation', 'action'],
            ['单臂绳索肩推', 5.0, '单侧绳索推肩', 'action'],
            ['绳索弯举', 4.5, '低位绳索弯举 Cable Curl', 'action'],
            ['绳索锤式弯举', 4.5, '绳索锤子弯举 Rope Hammer Curl', 'action'],
            ['单臂绳索弯举', 4.5, '单侧绳索弯举', 'action'],
            ['绳索反握弯举', 4.5, '反握绳索弯举 Reverse Cable Curl', 'action'],
            ['高位绳索弯举（十字弯举）', 4.5, '十字弯举 高位弯举 High Cable Curl', 'action'],
            ['绳索腕弯举', 3.5, '腕屈肌训练 Cable Wrist Curl', 'action'],
            ['绳索三头下压（直杆）', 4.5, '直杆下压 Bar Pushdown', 'action'],
            ['绳索三头下压（绳把）', 4.5, '绳把下压 Rope Pushdown', 'action'],
            ['单臂绳索三头下压', 4.5, '单侧下压 One Arm Pushdown', 'action'],
            ['反握三头下压', 4.5, '反握下压 Reverse Grip Pushdown', 'action'],
            ['绳索过顶臂屈伸', 4.5, '绳索颈后臂屈伸 Overhead Cable Extension', 'action'],
            ['单臂绳索过顶臂屈伸', 4.5, '单侧过顶臂屈伸', 'action'],
            ['绳索俯身臂屈伸', 4.5, '绳索后踢臂屈伸 Cable Kickback', 'action'],
            ['绳索后踢腿', 4.5, '绳索后踢 臀后踢 Cable Glute Kickback', 'action'],
            ['绳索髋外展', 4.0, '绳索外展 Cable Hip Abduction', 'action'],
            ['绳索髋内收', 4.0, '绳索内收 Cable Hip Adduction', 'action'],
            ['绳索髋屈曲', 4.0, '绳索抬腿 髋屈肌 Cable Hip Flexion', 'action'],
            ['绳索箭步蹲', 5.5, '绳索弓步 Cable Lunge', 'action'],
            ['绳索罗马尼亚硬拉', 5.5, '绳索RDL Cable Romanian Deadlift', 'action'],
            ['绳索后拉（臀）', 5.0, '绳索顶髋 Cable Pull Through', 'action'],
            ['单腿腿屈伸', 4.5, '单侧腿屈伸 Single Leg Extension', 'action'],
            ['单腿腿弯举', 4.5, '单侧腿弯举 Single Leg Curl', 'action'],
            ['俯卧腿弯举', 5.0, '俯卧后屈 Lying Leg Curl', 'action'],
            ['坐姿腿弯举', 5.0, '坐姿后屈 Seated Leg Curl', 'action'],
            ['站姿单腿弯举', 4.5, '站姿后屈 Standing Leg Curl', 'action'],
            ['腿举机（高脚位）', 5.5, '高脚位腿举 练臀腿举', 'action'],
            ['腿举机（低脚位）', 5.5, '低脚位腿举 练股四头腿举', 'action'],
            ['腿举机（宽站距）', 5.5, '宽距腿举', 'action'],
            ['腿举机（窄站距）', 5.5, '窄距腿举', 'action'],
            ['史密斯深蹲', 6.0, '史密斯蹲 Smith Squat', 'action'],
            ['史密斯卧推', 5.5, '史密斯推胸 Smith Bench Press', 'action'],
            ['史密斯肩推', 5.0, '史密斯推肩 Smith Shoulder Press', 'action'],
            ['史密斯划船', 5.5, '史密斯俯身划船 Smith Row', 'action'],
            ['史密斯箭步蹲', 5.5, '史密斯弓步 Smith Lunge', 'action'],
            ['史密斯提踵', 4.5, '史密斯小腿提踵 Smith Calf Raise', 'action'],
            ['绳索转体', 4.5, '绳索旋转 Cable Rotation', 'action'],
            ['绳索伐木', 4.5, '伐木式 Woodchopper', 'action'],
            ['绳索侧屈', 4.0, '绳索侧弯 Cable Side Bend', 'action'],
        ],
    },
    {
        category: '自由重量',
        items: [
            ['哑铃', 5.5, '哑铃训练 自由哑铃 Dumbbell'],
            ['哑铃凳（卧推 / 上斜）', 5.5],
            ['杠铃', 6.0, '自由杠铃 Barbell'],
            ['卧推架', 6.0],
            ['深蹲架 /  Smith 架', 6.0],
            ['硬拉台', 6.0],
            ['奥林匹克举重台', 7.0],
            ['奥杆 / 曲杆', 6.0],
            ['杠铃片', 5.0],
            ['壶铃', 7.0, 'Kettlebell'],
            ['壶铃摆荡', 9.0],
            ['药球', 6.0],
            ['沙袋 / 沙铃', 5.0],
            ['棒铃（Macebell）', 6.5],
            ['牛角包 / 保加利亚包', 6.0],
            ['负重背心', 6.0],
            ['负重沙袋绑腿', 5.5],
            ['力量举三项（深蹲/卧推/硬拉）', 6.5],
            ['奥林匹克举重（抓举/挺举）', 8.0],
            ['保加利亚分腿蹲', 6.0, '保加利亚蹲 分腿蹲 哑铃保加利亚蹲 后脚抬高蹲 Bulgarian Split Squat'],
            ['罗马尼亚硬拉', 6.0, 'RDL 哑铃罗马尼亚硬拉 杠铃罗马尼亚硬拉'],
            ['哑铃卧推', 6.0, '平板哑铃卧推 哑铃平板卧推'],
            ['上斜哑铃卧推', 6.0, '上斜卧推 哑铃上斜推'],
            ['哑铃肩推', 5.5, '坐姿哑铃推举 哑铃推肩 哑铃推举'],
            ['杠铃划船', 6.0, '俯身杠铃划船 杠铃俯身划船 Bent Over Row'],
            ['单臂哑铃划船', 5.5, '哑铃划船 单臂划船 One Arm Row'],
            ['高脚杯深蹲', 6.0, '杯式深蹲 壶铃深蹲 哑铃深蹲 Goblet Squat'],
            ['哑铃箭步蹲', 5.5, '哑铃弓步蹲 行走箭步蹲 哑铃分腿蹲'],
            ['杠铃臀推', 6.0, '臀推 杠铃臀推 顶髋 Hip Thrust'],
            ['哑铃侧平举', 4.5, '侧平举 哑铃飞鸟 肩中束'],
            ['哑铃弯举', 4.5, '二头弯举 哑铃二头弯举 Bicep Curl'],
            ['锤式弯举', 4.5, '锤子弯举 哑铃锤式弯举 Hammer Curl'],
            ['窄距卧推', 6.0, '窄握卧推 三头卧推 Close Grip Bench'],
            ['俯身飞鸟', 4.5, '俯身哑铃飞鸟 反向飞鸟 三角肌后束'],
            ['过顶臂屈伸', 4.5, '哑铃臂屈伸 颈后臂屈伸 过顶三头'],
            ['壶铃硬拉', 6.0, '壶铃罗马尼亚硬拉'],
            ['单腿硬拉', 5.5, '单腿罗马尼亚硬拉 哑铃单腿硬拉'],
            // 自由重量器械变体与动作补充
            ['六角杠铃（Trap Bar）', 6.5, '六角杠 梯形杠 Trap Bar Hex Bar'],
            ['瑞士杠铃（Swiss Bar）', 6.0, '多握杠 Swiss Bar Football Bar'],
            ['安全杠铃（Safety Squat Bar）', 6.0, '安全深蹲杠 SSB'],
            ['短杠铃 / 训练杆', 5.5, '短杠 小杠铃 Short Barbell'],
            ['可调节哑铃', 5.5, '快调哑铃 可调重量哑铃 Adjustable Dumbbell'],
            ['六角哑铃', 5.5, '六角包胶哑铃 Hex Dumbbell'],
            ['壶铃抓举', 9.0, '壶铃单臂抓举 Kettlebell Snatch'],
            ['壶铃高翻', 8.5, '壶铃翻举 Kettlebell Clean'],
            ['壶铃土耳其起立', 6.0, '土耳其起立 Turkish Get Up'],
            ['杠铃深蹲', 6.5, '杠铃后蹲 颈后深蹲 Barbell Squat'],
            ['杠铃前蹲', 6.5, '前蹲 颈前深蹲 Front Squat'],
            ['相扑硬拉', 6.5, '宽站距硬拉 Sumo Deadlift'],
            ['杠铃过顶推举', 6.0, '站姿推举 军推 Overhead Press'],
            ['杠铃弯举', 4.5, '站姿杠铃弯举 Barbell Curl'],
            ['阿诺德推举', 5.5, '阿诺德压肩 Arnold Press'],
            ['上斜哑铃飞鸟', 5.0, '上斜飞鸟 Incline Dumbbell Fly'],
            ['单臂哑铃肩推', 5.0, '单侧推肩 One Arm Shoulder Press'],
            ['哑铃卷腹', 4.5, '负重卷腹 Dumbbell Crunch'],
            ['哑铃农夫行走', 6.5, '双手哑铃行走 Farmer Walk'],
            ['链铃 / 负重铁链', 6.0, '铁链 负重链 Weight Chain'],
            // 动作变式补齐：自由重量的角度、握法、单双侧变式（action 标记不进拍照识别闭集）
            ['平板杠铃卧推', 6.0, '杠铃平板卧推 Barbell Bench Press', 'action'],
            ['上斜杠铃卧推', 6.0, '杠铃上斜卧推 Incline Barbell Press', 'action'],
            ['下斜杠铃卧推', 6.0, '杠铃下斜卧推 Decline Barbell Press', 'action'],
            ['下斜哑铃卧推', 6.0, '哑铃下斜卧推 Decline Dumbbell Press', 'action'],
            ['哑铃飞鸟', 5.0, '平板哑铃飞鸟 Dumbbell Fly', 'action'],
            ['地板卧推', 6.0, '杠铃地板卧推 Floor Press', 'action'],
            ['哑铃地板卧推', 5.5, '地板哑铃卧推', 'action'],
            ['单臂哑铃卧推', 5.5, '单侧哑铃卧推', 'action'],
            ['反握杠铃划船', 6.0, '反握划船 Underhand Barbell Row', 'action'],
            ['正握杠铃划船', 6.0, '正握划船 Overhand Barbell Row', 'action'],
            ['T杠划船（自由重量）', 6.0, 'T杆划船 地雷管划船 Landmine Row', 'action'],
            ['胸托哑铃划船', 5.5, '胸靠哑铃划船 Chest Supported Dumbbell Row', 'action'],
            ['双臂哑铃划船', 5.5, '俯身双臂哑铃划船', 'action'],
            ['杠铃耸肩', 5.0, '耸肩 Barbell Shrug', 'action'],
            ['哑铃耸肩', 4.5, '哑铃斜方肌 Dumbbell Shrug', 'action'],
            ['哑铃硬拉', 6.0, '哑铃传统硬拉 Dumbbell Deadlift', 'action'],
            ['架上硬拉', 6.5, '半程硬拉 Rack Pull', 'action'],
            ['赤字硬拉', 6.5, '垫高硬拉 Deficit Deadlift', 'action'],
            ['直腿硬拉', 6.0, '直腿拉 Stiff Leg Deadlift', 'action'],
            ['杠铃早安式', 5.5, '早安式体前屈 Good Morning', 'action'],
            ['哑铃前平举', 4.5, '前平举 Dumbbell Front Raise', 'action'],
            ['杠铃前平举', 4.5, '杠铃前举 Barbell Front Raise', 'action'],
            ['哑铃直立划船', 5.0, '哑铃直立提拉 Dumbbell Upright Row', 'action'],
            ['杠铃直立划船', 5.0, '杠铃直立提拉 Barbell Upright Row', 'action'],
            ['坐姿哑铃侧平举', 4.5, '坐姿侧平举 Seated Lateral Raise', 'action'],
            ['单臂哑铃侧平举', 4.5, '单侧侧平举 One Arm Lateral Raise', 'action'],
            ['哑铃后束划船', 5.0, '后束划船 Rear Delt Row', 'action'],
            ['借力推举', 6.0, '杠铃借力推 Push Press', 'action'],
            ['哑铃借力推举', 5.5, '哑铃借力推 Dumbbell Push Press', 'action'],
            ['哑铃交替弯举', 4.5, '交替弯举 Alternating Curl', 'action'],
            ['哑铃集中弯举', 4.5, '集中弯举 Concentration Curl', 'action'],
            ['上斜哑铃弯举', 4.5, '上斜弯举 Incline Curl', 'action'],
            ['哑铃牧师凳弯举', 4.5, '牧师凳哑铃弯举 Preacher Curl', 'action'],
            ['曲杆弯举', 4.5, 'EZ杆弯举 EZ Bar Curl', 'action'],
            ['反握杠铃弯举', 4.5, '反握弯举 Reverse Barbell Curl', 'action'],
            ['哑铃腕弯举', 3.5, '腕弯举 Wrist Curl', 'action'],
            ['哑铃仰卧臂屈伸', 4.5, '仰卧哑铃臂屈伸 Lying Extension', 'action'],
            ['杠铃仰卧臂屈伸（碎颅者）', 5.0, '碎颅者 Skull Crusher', 'action'],
            ['哑铃俯身臂屈伸', 4.5, '哑铃后踢 Dumbbell Kickback', 'action'],
            ['窄距哑铃卧推', 5.5, '窄握哑铃卧推 Close Grip Dumbbell Press', 'action'],
            ['杠铃箭步蹲', 6.0, '杠铃弓步 Barbell Lunge', 'action'],
            ['哑铃后撤步弓步', 5.5, '后撤步箭步蹲 Reverse Lunge', 'action'],
            ['哑铃侧弓步', 5.5, '哑铃侧蹲 Dumbbell Side Lunge', 'action'],
            ['哑铃相扑深蹲', 5.5, '哑铃宽站距深蹲 Sumo Dumbbell Squat', 'action'],
            ['杠铃箱式深蹲', 6.5, '箱式深蹲 Box Squat', 'action'],
            ['哑铃台阶上步', 5.5, '台阶上步 Step Up', 'action'],
            ['杠铃台阶上步', 6.0, '杠铃上台阶 Barbell Step Up', 'action'],
            ['哑铃臀推', 5.5, '哑铃顶髋 Dumbbell Hip Thrust', 'action'],
            ['单腿哑铃臀推', 5.0, '单腿臀推 Single Leg Hip Thrust', 'action'],
            ['哑铃罗马尼亚硬拉', 6.0, '哑铃RDL Dumbbell Romanian Deadlift', 'action'],
            ['杠铃罗马尼亚硬拉', 6.0, '杠铃RDL Barbell Romanian Deadlift', 'action'],
            ['哑铃提踵', 4.5, '哑铃小腿提踵 Dumbbell Calf Raise', 'action'],
            ['杠铃提踵', 5.0, '杠铃小腿提踵 Barbell Calf Raise', 'action'],
            ['坐姿哑铃提踵', 4.0, '坐姿提踵 Seated Calf Raise', 'action'],
            ['哑铃侧屈', 4.0, '哑铃侧弯 Dumbbell Side Bend', 'action'],
        ],
    },
    {
        category: '功能训练',
        items: [
            ['单杠（引体向上）', 6.0],
            ['双杠（臂屈伸）', 6.0],
            ['TRX 悬挂带', 5.0, 'TRX 悬吊训练'],
            ['战绳（Battle Rope）', 8.0],
            ['悬吊训练带', 5.0],
            ['拉力绳 / 弹力带', 4.0, '弹力带 阻力带 Resistance Band'],
            ['健身球 / 平衡球', 3.5],
            ['波速球（BOSU）', 4.5],
            ['平衡垫', 3.5],
            ['敏捷梯', 6.0],
            ['跳箱（Plyo Box）', 7.0, '跳箱 箱式跳跃'],
            ['障碍栏 / 跨栏架', 6.5],
            ['药球砸地', 7.0],
            ['拳击沙袋', 7.0],
            ['速度球 / 梨形球', 6.5],
            ['手靶 / 脚靶', 6.5],
            ['攀岩墙 / 攀岩机', 8.0],
            ['雪橇推拉（Sled）', 8.0],
            ['轮胎翻转', 9.0],
            ['农夫行走', 6.5, ' Farmer Walk'],
            ['瑜伽垫（核心 / 拉伸）', 2.5],
            ['泡沫轴 / 筋膜放松', 2.5],
            ['HIIT 高强度间歇训练', 9.0],
            ['循环训练站', 7.0],
            ['负重引体向上', 7.0, '负重引体 引体向上 Weighted Pull Up'],
            // 功能训练 / 体能器械与动作补充（CrossFit / HYROX / 康复激活）
            ['体操吊环', 6.0, '吊环 悬挂吊环 Gymnastic Rings'],
            ['阻力雪橇推拉', 8.0, '推雪橇 拉雪橇 Sled Push Pull'],
            ['战绳波浪', 8.5, '甩战绳 Battle Rope Waves'],
            ['药球旋转抛投', 7.0, '药球砸墙 旋转抛投 Medicine Ball Throw'],
            ['Pallof 抗旋转推', 4.0, '抗旋转 帕洛夫推 Pallof Press'],
            ['绳索卷腹', 4.5, '跪姿绳索卷腹 Cable Crunch'],
            ['弹力带髋外展', 4.0, '弹力带蚌式 臀中肌激活 Band Abduction'],
            ['弹力带肩外旋', 3.5, '肩袖激活 弹力带外旋 Band External Rotation'],
            ['弹力带面拉', 4.0, '弹力带后束 Band Face Pull'],
            ['北欧腿弯举', 6.0, '北欧腘绳肌弯举 Nordic Hamstring Curl'],
            ['丹麦腿弯举', 5.5, '丹麦腘绳肌 Danish Hamstring Curl'],
            ['单杠悬垂', 3.5, '悬垂  hangs Dead Hang'],
            ['靠墙倒立撑', 6.0, '倒立撑 Handstand Push Up'],
            ['熊爬', 5.5, '熊式爬行 Bear Crawl'],
            ['螃蟹步', 5.0, '蟹步 Crab Walk'],
            ['深蹲跳', 8.0, '跳跃深蹲 Squat Jump'],
            ['立定跳远', 7.0, '原地跳远 Standing Long Jump'],
            ['箱式跳跃', 7.5, '跳箱 Box Jump'],
            ['CrossFit 综合体能', 8.5, '交叉fit 综合体能 WOD'],
            ['HYROX 模拟训练', 8.5, 'HYROX 混合体能赛'],
            ['筋膜枪放松', 2.0, '筋膜枪 肌肉放松 Massage Gun'],
            ['拉伸带 / 瑜伽带', 2.5, '瑜伽带 拉伸带 Stretch Strap'],
            ['瑜伽砖', 2.5, '瑜伽辅具 Yoga Block'],
            ['抱石 / 攀岩', 7.5, '室内攀岩 抱石 Bouldering'],
        ],
    },
    {
        category: '居家徒手',
        items: [
            ['徒手深蹲', 5.0, '深蹲 自重深蹲 Squat'],
            ['箭步蹲', 5.0],
            ['俯卧撑', 5.0],
            ['平板支撑', 3.8],
            ['卷腹 / 仰卧起坐', 4.5],
            ['臀桥', 4.0],
            ['开合跳', 8.0],
            ['波比跳', 10.0],
            ['登山跑', 8.0],
            ['高抬腿', 8.0],
            ['原地踏步', 3.5],
            ['爬楼梯（真实楼梯）', 8.0, '爬楼梯 走楼梯'],
            ['跳绳', 11.0],
            ['健腹轮', 5.0],
            ['俯卧撑支架', 5.0],
            ['仰卧板 / 仰卧起坐板', 4.0],
            ['家用折叠跑步机', 6.0],
            ['家用划船机', 6.5],
            ['普拉提核心床（Reformer）', 3.5],
            ['瑜伽', 2.5],
            ['普拉提', 3.0],
            ['拉伸 / 放松', 2.3],
            ['太极', 3.0],
            ['靠墙静蹲', 4.0, '静蹲 靠墙蹲 股四头静蹲 Wall Sit'],
            ['单腿臀桥', 4.0, '单腿顶髋'],
            ['侧弓步', 5.0, '侧向弓步 侧蹲 Side Lunge'],
            ['死虫式', 3.5, '死虫 核心稳定 Dead Bug'],
            ['鸟狗式', 3.5, '鸟狗 核心稳定 Bird Dog'],
            ['俄罗斯转体', 4.5, '转体 腹斜肌 Russian Twist'],
            ['超人式', 3.5, '超人 背伸 Superman'],
            ['提踵（徒手）', 4.0, '原地提踵 小腿提踵 Calf Raise'],
            ['侧平板支撑', 3.8, '侧支撑 侧桥 Side Plank'],
            // 居家徒手动作细化与拉伸放松
            ['相扑深蹲', 5.0, '宽站距深蹲 Sumo Squat'],
            ['反向弓步', 5.0, '后撤步箭步蹲 Reverse Lunge'],
            ['臀桥行进', 5.0, '行走臀桥 Glute Bridge Walk'],
            ['蚌式开合', 3.5, '侧卧蚌式 Clamshell'],
            ['侧卧抬腿', 3.5, '侧卧直腿抬高 Side Leg Raise'],
            ['宽距俯卧撑', 5.0, '宽握俯卧撑 Wide Push Up'],
            ['钻石俯卧撑', 5.5, '窄距俯卧撑 Diamond Push Up'],
            ['下斜俯卧撑', 5.5, '脚垫高俯卧撑 Decline Push Up'],
            ['派克俯卧撑', 6.0, '下犬俯卧撑 Pike Push Up'],
            ['反向卷腹', 4.5, '仰卧抬臀卷腹 Reverse Crunch'],
            ['自行车卷腹', 5.0, '空中踩单车 Bicycle Crunch'],
            ['仰卧抬腿', 4.5, '直腿抬高 Lying Leg Raise'],
            ['单腿提踵', 4.0, '单脚提踵 Single Leg Calf Raise'],
            ['靠墙天使', 3.0, 'Wall Angel 肩胛激活'],
            ['胸椎旋转', 2.5, '胸椎灵活性 Thoracic Rotation'],
            ['髋关节环绕', 2.5, '髋部绕环 Hip Circles'],
            ['肩关节环绕', 2.5, '肩部绕环 Shoulder Rolls'],
            ['猫牛式', 2.5, '猫牛 Cat Cow'],
            ['下犬式', 2.5, '下犬式 Downward Dog'],
            ['婴儿式', 2.0, '婴儿式 Child Pose'],
            ['束角式', 2.0, '蝴蝶坐 Butterfly Pose'],
            ['坐姿前屈', 2.0, '坐位体前屈 Seated Forward Bend'],
        ],
    },
    {
        category: '户外与运动',
        items: [
            ['户外跑步', 9.0],
            ['户外快走', 4.3],
            ['竞走', 5.5],
            ['户外骑行', 7.0],
            ['通勤骑行', 4.0],
            ['动感骑行（室内）', 8.0],
            ['徒步', 6.0],
            ['登山', 7.5],
            ['游泳 · 自由泳', 8.0],
            ['游泳 · 蛙泳', 7.0],
            ['游泳 · 仰泳', 7.0],
            ['篮球', 6.5],
            ['羽毛球', 5.5],
            ['乒乓球', 4.0],
            ['网球', 7.0],
            ['足球', 7.0],
            ['排球', 4.0],
            ['轮滑 / 滑板', 7.0],
            ['滑雪', 7.0],
            ['拳击 / 散打', 7.5],
            ['搏击操', 8.0],
            ['有氧操 / 健身操', 7.0],
            ['尊巴 / 舞蹈', 5.0],
            ['划船（户外）', 7.0],
            ['越野跑', 9.5, '山地跑 Trail Running'],
            ['骑行爬坡', 8.5, '爬坡骑行 Hill Climb Cycling'],
            ['皮划艇 / 桨板', 5.5, 'Kayak SUP 桨板'],
            ['广场舞', 4.5, '广场健身舞'],
            ['拉丁舞 / 交谊舞', 4.5, '舞蹈 Ballroom Dance'],
            ['飞盘', 5.0, '极限飞盘 Frisbee'],
            ['高尔夫（步行）', 4.5, '高尔夫 Golf'],
            ['射箭', 3.5, 'Archery'],
            ['保龄球', 3.5, 'Bowling'],
            ['台球 / 桌球', 2.5, '斯诺克 Billiards'],
            ['钓鱼', 2.5, '垂钓 Fishing'],
            ['园艺 / 浇花', 3.5, '种花 Gardening'],
            ['露营搭建', 3.5, '搭帐篷 Camping'],
        ],
    },
];

const HOT_KEYWORDS = ['保加利亚蹲', '爬楼机', '推胸', '划船', '硬拉', '臀推', '深蹲', '面拉', '弯举', '提踵', 'Glutebuilder', '髋伸展', '3D多角度髋外展', '钟摆', '臀冲', '前蹲', '壶铃抓举', '北欧腿弯举', 'HYROX', 'AMT'];

// 器械外形缩略图映射（assets/equip/ 下 42 张统一风格线稿图）
// 真实图标来自 freeicon.com 免费商用线稿包，缺失外形按同风格自绘；按顺序优先命中
const ICON_RULES = [
    { key: 'stair', re: /爬楼|楼梯机|踏步登山|台阶器|爬梯机|攀爬机|迷你踏步|真实楼梯/ },
    { key: 'elliptical', re: /椭圆|AMT|多功能体适一体|太空漫步|空中漫步/ },
    { key: 'rower', re: /划船|测功仪|Rower/ },
    { key: 'ski_erg', re: /滑雪机|SkiErg/ },
    { key: 'treadmill', re: /跑步机|走步机|蹦床/ },
    { key: 'bike_recumbent', re: /卧式|靠背式健身车/ },
    { key: 'bike', re: /动感单车|Spinner|健身车|风阻单车|室内骑行车|UBC|手脚复合|摇臂机|骑行/ },
    { key: 'leg_press', re: /腿举|倒蹬|蹬腿|哈克/ },
    { key: 'leg_ext', re: /腿屈伸|腿伸展|腿弯举|后屈|北欧|丹麦/ },
    { key: 'hip', re: /臀|髋外展|髋内收|髋屈肌|髋伸展|后蹬|摆腿|蚌式|侧卧抬腿/ },
    { key: 'calf', re: /提踵|小腿/ },
    { key: 'shoulder_press', re: /肩推|推肩|肩膊提升|耸肩|侧平举|肩外旋|颈部|阿诺德|过顶推举/ },
    { key: 'arm_curl', re: /二头弯举|三头|臂屈伸|牧师凳|弯举机|弯举架|锤式弯举/ },
    { key: 'lat_pulldown', re: /高位下拉|下拉器|拉杆划船|坐姿划船|T 杠划船|双轴坐式划船|双轴高拉|胸托式划船|VERSA 双轴坐姿划船|低位拉力|反握高位下拉|挂片式高位下拉|挂片式坐姿划船|直臂下压/ },
    { key: 'cable', re: /龙门架|飞鸟|绳索|拉力器|大飞鸟|单臂|面拉|综合训练器|三方位|推胸|夹胸|组合多功能/ },
    { key: 'pullup', re: /引体|单杠/ },
    { key: 'dip', re: /双杠/ },
    { key: 'rack', re: /深蹲架|力量架|综合架|训练架|史密斯|悬垂举腿|Queenax|5 连|五连|框架机/ },
    { key: 'bench_press', re: /卧推架|卧推凳|挂片式卧推凳/ },
    { key: 'bench', re: /训练凳|哑铃凳|硬拉台|举重台|腹肌板|仰卧板|罗马椅|罗马凳|挺身/ },
    { key: 'weightlifting', re: /力量举三项|奥林匹克举重|抓举|高翻|土耳其起立|硬拉|保加利亚|罗马尼亚/ },
    { key: 'barbell', re: /杠铃|奥杆|曲杆|铁链/ },
    { key: 'dumbbell_rack', re: /哑铃架|坐姿哑铃推举架|哑铃托架/ },
    { key: 'dumbbell', re: /哑铃/ },
    { key: 'kettlebell', re: /壶铃|棒铃|牛角包|沙袋|沙铃/ },
    { key: 'battle_rope', re: /战绳|TRX|悬吊|悬挂带|体操吊环/ },
    { key: 'band', re: /弹力带|拉力绳|阻力带/ },
    { key: 'punching', re: /拳击沙袋|沙袋/ },
    { key: 'boxing', re: /拳击|搏击|手靶|脚靶|速度球/ },
    { key: 'ball', re: /药球|健身球|平衡球|波速球|平衡垫/ },
    { key: 'box', re: /跳箱|敏捷梯|障碍栏|攀岩|抱石/ },
    { key: 'sled', re: /雪橇|轮胎翻转|农夫行走/ },
    { key: 'roller', re: /泡沫轴|筋膜|瑜伽砖/ },
    { key: 'jump_rope', re: /跳绳|开合跳|波比跳|登山跑|高抬腿|原地踏步/ },
    { key: 'hand_grip', re: /握力/ },
    { key: 'stretch', re: /拉伸|放松|瑜伽|普拉提|太极/ },
    { key: 'core', re: /卷腹|腹肌|平板|核心|死虫|鸟狗|俄罗斯转体|Pallof|抗旋转|仰卧抬腿|猫牛|下犬|婴儿式|束角|前屈|靠墙天使|胸椎|髋关节环绕|肩关节环绕|健腹轮|转腰|下背伸展|超人式|负重腰带|负重背心/ },
    { key: 'outdoor', re: /户外跑步|越野跑|竞走|户外快走|徒步|登山|广场舞|舞蹈|尊巴|有氧操|园艺|露营|射箭|钓鱼|交谊舞/ },
    { key: 'swim', re: /游泳|皮划艇|桨板/ },
    { key: 'winter', re: /滑雪|轮滑|滑板|滑冰/ },
    { key: 'ball_sport', re: /篮球|羽毛球|乒乓球|网球|足球|排球|高尔夫|台球|保龄球|飞盘/ },
    { key: 'bodyweight', re: /徒手|深蹲|弓步|箭步|俯卧撑|臀桥|侧弓步|靠墙静蹲|西西蹲|站姿推举|窄距卧推|靠墙倒立|熊爬|螃蟹步|立定跳远|箱式跳跃|HIIT|CrossFit|HYROX|循环训练站|爬绳|攀登/ },
];

function iconKeyOf(name) {
    for (let i = 0; i < ICON_RULES.length; i++) {
        if (ICON_RULES[i].re.test(name)) return ICON_RULES[i].key;
    }
    return 'leg_press'; // 未明确归类时，用通用固定器械外形
}

function iconOf(item) {
    const key = typeof item === 'string' ? iconKeyOf(item) : (item && item.iconKey) || iconKeyOf(item && item.name);
    return '/assets/equip/' + key + '.png';
}

// 按器械名称取图标：优先精确命中器械库，未命中时按名称关键词归类
function iconOfName(name) {
    const eq = findEquipment(name);
    if (eq) return eq.icon;
    return iconOf(String(name || ''));
}

function musclesOf(name, category) {
    for (let i = 0; i < MUSCLE_RULES.length; i++) {
        if (MUSCLE_RULES[i].re.test(name)) return MUSCLE_RULES[i].keys.slice();
    }
    if (category === '功能训练') {
        if (/引体|双杠/.test(name)) return ['back', 'triceps', 'chest'];
        if (/雪橇|轮胎|农夫行走|攀岩/.test(name)) return ['quads', 'glutes', 'core'];
    }
    return [];
}

function initialOf(text) {
    const ch = String(text || '').charAt(0);
    return INITIALS[ch] || '#';
}

const EQUIPMENT_CATEGORIES = GROUPS.map(function (g) { return g.category; });
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

const EQUIPMENT = [];
GROUPS.forEach(function (g, gi) {
    g.items.forEach(function (item, ii) {
        const name = item[0];
        // 第 4 项写 'cardio' 可覆盖分类默认，按时长记录（用于健身房有氧器械）
        const strength = STRENGTH_CATEGORIES.indexOf(g.category) >= 0 && item[3] !== 'cardio';
        const muscles = musclesOf(name, g.category);
        const aliasText = ((item[2] || '') + ' ' + (EXTRA_ALIASES[name] || '')).trim();
        const muscleText = muscleLabels(muscles).join('·');
        const gym = g.category === AFTERWORK_GYM || AFTERWORK_KNOWN.indexOf(name) >= 0 ? AFTERWORK_GYM : '';
        const iconKey = iconKeyOf(name);
        EQUIPMENT.push({
            id: 'eq_' + gi + '_' + ii,
            category: g.category,
            name: name,
            iconKey: iconKey,
            icon: '/assets/equip/' + iconKey + '.png',
            met: item[1],
            strength: strength,
            action: item[3] === 'action',
            muscles: muscles,
            muscleText: muscleText,
            aliases: aliasText,
            gym: gym,
            initial: initialOf(name),
            searchText: (name + ' ' + aliasText + ' ' + g.category + ' ' + gym + ' ' + muscleText).toLowerCase(),
        });
    });
});

function queryEquipment(category, keyword, muscleKey) {
    const kw = (keyword || '').trim().toLowerCase();
    return EQUIPMENT.filter(function (item) {
        if (category && category !== '全部') {
            if (category === AFTERWORK_GYM) {
                if (item.gym !== AFTERWORK_GYM) return false;
            } else if (item.category !== category) {
                return false;
            }
        }
        if (muscleKey && item.muscles.indexOf(muscleKey) === -1) return false;
        if (kw) {
            if (/^[a-z]$/.test(kw)) {
                if (item.initial !== kw.toUpperCase()) return false;
            } else if (item.searchText.indexOf(kw) === -1) {
                return false;
            }
        }
        return true;
    });
}

// 生成索引分组：mode = 'category' | 'muscle' | 'letter'
function buildIndex(mode, keyword) {
    const items = queryEquipment('全部', keyword);
    let groups = [];
    let order = [];
    if (mode === 'muscle') {
        order = MUSCLES.map(function (m) { return m.key; }).concat(['other']);
        groups = order.map(function (key) {
            const found = MUSCLES.find(function (m) { return m.key === key; });
            return {
                key: key,
                label: found ? found.label : '其他 / 全身',
                items: items.filter(function (it) { return key === 'other' ? it.muscles.length === 0 : it.muscles.indexOf(key) >= 0; }),
            };
        });
    } else if (mode === 'letter') {
        order = ALPHABET.concat(['#']);
        groups = order.map(function (ch) {
            return {
                key: ch,
                label: ch,
                items: items.filter(function (it) { return it.initial === ch; }),
            };
        });
    } else {
        order = EQUIPMENT_CATEGORIES;
        groups = order.map(function (cat) {
            return {
                key: cat,
                label: cat,
                items: items.filter(function (it) {
                    return cat === AFTERWORK_GYM ? it.gym === AFTERWORK_GYM : it.category === cat;
                }),
            };
        });
    }
    return groups.map(function (g) {
        return { key: g.key, label: g.label, count: g.items.length, items: g.items };
    }).filter(function (g) { return g.count > 0; });
}

function findEquipment(name) {
    return EQUIPMENT.find(function (item) { return item.name === name; }) || null;
}

function musclesByNames(names) {
    const keys = {};
    (names || []).forEach(function (name) {
        const eq = findEquipment(name);
        if (eq) eq.muscles.forEach(function (k) { keys[k] = true; });
    });
    return MUSCLES.filter(function (m) { return keys[m.key]; }).map(function (m) { return m.key; });
}

function muscleLabels(keys) {
    return (keys || []).map(function (key) {
        const found = MUSCLES.find(function (m) { return m.key === key; });
        return found ? found.label : '';
    }).filter(Boolean);
}

function calcWorkoutKcal(met, minutes, weightKg) {
    const m = Number(met);
    const t = Number(minutes);
    const w = Number(weightKg);
    if (!Number.isFinite(m) || !Number.isFinite(t) || !Number.isFinite(w) || m <= 0 || t <= 0 || w <= 0) return 0;
    return Math.round(m * w * t / 60);
}

// 力量组数推算训练时长：每组约 2 分钟（含组间休息），每个动作额外 3 分钟换器械/热身
function calcStrengthMinutes(exercises) {
    let sets = 0;
    (exercises || []).forEach(function (ex) {
        sets += (ex.sets || []).length;
    });
    if (sets === 0) return 0;
    return Math.max(10, sets * 2 + (exercises || []).length * 3);
}

function calcStrengthVolume(exercises) {
    let volume = 0;
    let sets = 0;
    (exercises || []).forEach(function (ex) {
        (ex.sets || []).forEach(function (s) {
            volume += Number(s.kg || 0) * Number(s.reps || 0);
            sets++;
        });
    });
    return { volume: Math.round(volume), sets: sets };
}

module.exports = {
    MUSCLES,
    MUSCLE_HOTSPOTS,
    hotspotsForView,
    muscleOverlay,
    EQUIPMENT_CATEGORIES,
    HOT_KEYWORDS,
    ICON_RULES,
    iconKeyOf,
    iconOf,
    iconOfName,
    EQUIPMENT,
    queryEquipment,
    buildIndex,
    findEquipment,
    musclesByNames,
    muscleLabels,
    calcWorkoutKcal,
    calcStrengthMinutes,
    calcStrengthVolume,
};

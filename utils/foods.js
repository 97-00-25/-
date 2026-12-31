const BRANDS = ['全部', '罗森', '巴比馒头', '瑞幸', '沙县', '基础食材'];

const CATEGORIES = ['全部', '便当主食', '饭团寿司', '三明治', '包点', '饮品', '小吃加餐', '基础食材'];

// 数值说明：优先采用品牌官方/公开测评数据，三大营养素按配方估算（est 为 true 的条目为估算值）。
// 每份按常见单份分量计，可在记录时调整份量倍数。
const FOODS = [
    // ========== 罗森 · 便当主食 ==========
    { id: 'ls_01', brand: '罗森', category: '便当主食', name: '芝士咖喱猪排饭', kcal: 750, protein: 28, fat: 34, carbs: 82, unit: '份', est: true, tip: '实测 664–878 kcal；米饭半份+咖喱不拌饭约 500 kcal' },
    { id: 'ls_02', brand: '罗森', category: '便当主食', name: '奥尔良鸡排饭', kcal: 928, protein: 35, fat: 38, carbs: 108, unit: '份', est: true, tip: '去皮、米饭减半可省约 250 kcal' },
    { id: 'ls_03', brand: '罗森', category: '便当主食', name: '铁板烤鸡饭', kcal: 918, protein: 40, fat: 34, carbs: 104, unit: '份', est: true },
    { id: 'ls_04', brand: '罗森', category: '便当主食', name: '黑椒牛柳盖饭', kcal: 912, protein: 34, fat: 36, carbs: 106, unit: '份', est: true },
    { id: 'ls_05', brand: '罗森', category: '便当主食', name: '奶香滑蛋猪排饭', kcal: 958, protein: 32, fat: 46, carbs: 102, unit: '份', est: true },
    { id: 'ls_06', brand: '罗森', category: '便当主食', name: '板栗烧鸡饭', kcal: 832, protein: 36, fat: 28, carbs: 102, unit: '份', est: true },
    { id: 'ls_07', brand: '罗森', category: '便当主食', name: '洋风烤肉盖饭', kcal: 884, protein: 35, fat: 36, carbs: 100, unit: '份', est: true },
    { id: 'ls_08', brand: '罗森', category: '便当主食', name: '双笋腊鸭菜饭', kcal: 897, protein: 32, fat: 38, carbs: 104, unit: '份', est: true },
    { id: 'ls_09', brand: '罗森', category: '便当主食', name: '茄汁牛肉盖饭', kcal: 653, protein: 26, fat: 20, carbs: 90, unit: '份', est: true },
    { id: 'ls_10', brand: '罗森', category: '便当主食', name: '照烧鸡肉茄丁便当', kcal: 580, protein: 22, fat: 16, carbs: 86, unit: '份', est: true },
    { id: 'ls_11', brand: '罗森', category: '便当主食', name: '麻辣香锅饭', kcal: 1071, protein: 30, fat: 48, carbs: 124, unit: '份', est: true },
    { id: 'ls_12', brand: '罗森', category: '便当主食', name: '当红辣子鸡饭', kcal: 1079, protein: 38, fat: 52, carbs: 116, unit: '份', est: true },
    { id: 'ls_13', brand: '罗森', category: '便当主食', name: '烤鸡腿盖浇饭', kcal: 1156, protein: 45, fat: 50, carbs: 126, unit: '份', est: true },
    { id: 'ls_14', brand: '罗森', category: '便当主食', name: '腊味双拼煲仔饭', kcal: 1162, protein: 40, fat: 48, carbs: 128, unit: '份', est: true },
    { id: 'ls_15', brand: '罗森', category: '便当主食', name: '鱼香肉丝拌面', kcal: 1005, protein: 28, fat: 36, carbs: 132, unit: '份', est: true },
    { id: 'ls_16', brand: '罗森', category: '便当主食', name: '酸辣凉面', kcal: 621, protein: 16, fat: 22, carbs: 88, unit: '份', est: true },
    { id: 'ls_17', brand: '罗森', category: '便当主食', name: '辣茄肉酱培根意面', kcal: 511, protein: 19, fat: 20, carbs: 62, unit: '份', est: true },
    { id: 'ls_18', brand: '罗森', category: '便当主食', name: '皮蛋瘦肉粥', kcal: 144, protein: 8, fat: 3, carbs: 22, unit: '碗', est: true },

    // ========== 罗森 · 饭团寿司 ==========
    { id: 'ls_19', brand: '罗森', category: '饭团寿司', name: '虾仁蛋黄酱饭团', kcal: 156, protein: 6, fat: 5, carbs: 21, unit: '个', est: true },
    { id: 'ls_20', brand: '罗森', category: '饭团寿司', name: '照烧鸡肉饭团', kcal: 193, protein: 9, fat: 4, carbs: 30, unit: '个', est: true },
    { id: 'ls_21', brand: '罗森', category: '饭团寿司', name: '金枪鱼蛋黄酱饭团', kcal: 213, protein: 8, fat: 8, carbs: 27, unit: '个', est: true },
    { id: 'ls_22', brand: '罗森', category: '饭团寿司', name: '培根芝士至尊饭团', kcal: 218, protein: 8, fat: 9, carbs: 26, unit: '个', est: true },
    { id: 'ls_23', brand: '罗森', category: '饭团寿司', name: '炸鸡排至尊饭团', kcal: 420, protein: 15, fat: 18, carbs: 50, unit: '个', est: true },
    { id: 'ls_24', brand: '罗森', category: '饭团寿司', name: '三重奏饭团', kcal: 220, protein: 7, fat: 10, carbs: 26, unit: '个', est: true },
    { id: 'ls_25', brand: '罗森', category: '饭团寿司', name: '三文鱼蛋黄酱饭团', kcal: 209, protein: 8, fat: 9, carbs: 27, unit: '个', est: true },
    { id: 'ls_26', brand: '罗森', category: '饭团寿司', name: '厚蛋烧茄汁饭团', kcal: 217, protein: 6, fat: 9, carbs: 28, unit: '个', est: true },
    { id: 'ls_27', brand: '罗森', category: '饭团寿司', name: '炸鸡块茄汁饭团', kcal: 262, protein: 6, fat: 14, carbs: 29, unit: '个', est: true },
    { id: 'ls_28', brand: '罗森', category: '饭团寿司', name: '虾仁蛋黄酱中卷', kcal: 160, protein: 7, fat: 4, carbs: 24, unit: '份', est: true },
    { id: 'ls_29', brand: '罗森', category: '饭团寿司', name: '香辣鸡丝中卷', kcal: 174, protein: 9, fat: 3, carbs: 27, unit: '份', est: true },

    // ========== 罗森 · 三明治 ==========
    { id: 'ls_30', brand: '罗森', category: '三明治', name: '金枪鱼培根生菜三明治', kcal: 168, protein: 10, fat: 7, carbs: 16, unit: '个', est: true },
    { id: 'ls_31', brand: '罗森', category: '三明治', name: '烟熏培根鸡蛋三明治', kcal: 201, protein: 10, fat: 10, carbs: 18, unit: '个', est: true },
    { id: 'ls_32', brand: '罗森', category: '三明治', name: '火腿 MIX 三明治', kcal: 254, protein: 12, fat: 12, carbs: 25, unit: '个', est: true },
    { id: 'ls_33', brand: '罗森', category: '三明治', name: '芝士 MIX 三明治', kcal: 259, protein: 12, fat: 13, carbs: 25, unit: '个', est: true },
    { id: 'ls_34', brand: '罗森', category: '三明治', name: '全麦火腿鸡蛋三明治', kcal: 262, protein: 14, fat: 11, carbs: 28, unit: '个', est: true },
    { id: 'ls_35', brand: '罗森', category: '三明治', name: '照烧鸡腿排恰巴塔三明治', kcal: 283, protein: 12, fat: 14, carbs: 26, unit: '个', est: true },
    { id: 'ls_36', brand: '罗森', category: '三明治', name: '杂粮牛肉蔬菜三明治', kcal: 200, protein: 9, fat: 9, carbs: 21, unit: '个', est: true },
    { id: 'ls_37', brand: '罗森', category: '三明治', name: '香辣鸡排蔬菜三明治', kcal: 408, protein: 16, fat: 18, carbs: 44, unit: '个', est: true },

    // ========== 罗森 · 包点小吃 ==========
    { id: 'ls_38', brand: '罗森', category: '包点', name: '鲜肉包', kcal: 240, protein: 9, fat: 10, carbs: 28, unit: '个', est: true },
    { id: 'ls_39', brand: '罗森', category: '包点', name: '酸菜肉包', kcal: 236, protein: 9, fat: 10, carbs: 27, unit: '个', est: true },
    { id: 'ls_40', brand: '罗森', category: '包点', name: '香菇油菜包', kcal: 242, protein: 7, fat: 9, carbs: 33, unit: '个', est: true },
    { id: 'ls_41', brand: '罗森', category: '包点', name: '海菜梗丝肉包', kcal: 185, protein: 8, fat: 7, carbs: 22, unit: '个', est: true },
    { id: 'ls_42', brand: '罗森', category: '小吃加餐', name: '盐味鸡肉串', kcal: 118, protein: 10, fat: 6, carbs: 2, unit: '串', est: true },
    { id: 'ls_43', brand: '罗森', category: '小吃加餐', name: '碳烤鸡肉丸', kcal: 171, protein: 12, fat: 10, carbs: 5, unit: '串', est: true },
    { id: 'ls_44', brand: '罗森', category: '小吃加餐', name: '川辣炸鸡串', kcal: 199, protein: 12, fat: 13, carbs: 5, unit: '串', est: true },
    { id: 'ls_45', brand: '罗森', category: '小吃加餐', name: '藤椒鸡排', kcal: 289, protein: 18, fat: 18, carbs: 8, unit: '份', est: true },
    { id: 'ls_46', brand: '罗森', category: '小吃加餐', name: '蒜香琵琶腿', kcal: 289, protein: 20, fat: 19, carbs: 3, unit: '个', est: true },
    { id: 'ls_47', brand: '罗森', category: '小吃加餐', name: '香辣手枪腿', kcal: 434, protein: 28, fat: 30, carbs: 5, unit: '个', est: true },
    { id: 'ls_48', brand: '罗森', category: '小吃加餐', name: '冰皮月亮蛋糕（浓厚生巧）', kcal: 300, protein: 5, fat: 17, carbs: 31, unit: '个', est: true },

    // ========== 罗森 · 饮品（瓶装按整瓶估算） ==========
    { id: 'ls_49', brand: '罗森', category: '饮品', name: '罗森电解质运动饮料（500ml）', kcal: 120, protein: 0, fat: 0, carbs: 28, unit: '瓶', est: true, tip: '含糖型运动饮料，玫瑰葡萄/薄荷味，按约 28g 碳水估算' },
    { id: 'ls_50', brand: '罗森', category: '饮品', name: '外星人电解质水（0糖 500ml）', kcal: 0, protein: 0, fat: 0, carbs: 0, unit: '瓶', est: false, tip: '能量 0kJ/100ml，赤藓糖醇不产能；便利店常见' },
    { id: 'ls_51', brand: '罗森', category: '饮品', name: '宝矿力水特（500ml）', kcal: 125, protein: 0, fat: 0, carbs: 31, unit: '瓶', est: false },
    { id: 'ls_52', brand: '罗森', category: '饮品', name: '脉动（600ml）', kcal: 150, protein: 0, fat: 0, carbs: 37, unit: '瓶', est: true },
    { id: 'ls_53', brand: '罗森', category: '饮品', name: '佳得乐（600ml）', kcal: 150, protein: 0, fat: 0, carbs: 37, unit: '瓶', est: true },
    { id: 'ls_54', brand: '罗森', category: '饮品', name: '东方树叶 / 无糖茶（500ml）', kcal: 0, protein: 0, fat: 0, carbs: 0, unit: '瓶', est: false },
    { id: 'ls_55', brand: '罗森', category: '饮品', name: '茶π / 含糖茶（500ml）', kcal: 185, protein: 0, fat: 0, carbs: 46, unit: '瓶', est: true },
    { id: 'ls_56', brand: '罗森', category: '饮品', name: '可口可乐（500ml）', kcal: 215, protein: 0, fat: 0, carbs: 54, unit: '瓶', est: false },
    { id: 'ls_57', brand: '罗森', category: '饮品', name: '矿泉水 / 苏打水（500ml）', kcal: 0, protein: 0, fat: 0, carbs: 0, unit: '瓶', est: false },
    { id: 'ls_58', brand: '罗森', category: '饮品', name: '罗森现磨美式（中杯）', kcal: 12, protein: 0, fat: 0, carbs: 2, unit: '杯', est: true },

    // ========== 巴比馒头 ==========
    { id: 'bb_01', brand: '巴比馒头', category: '包点', name: '笋干肉包', kcal: 230, protein: 9, fat: 9, carbs: 28, unit: '个', est: true, tip: '按约 90g 肉包估算' },
    { id: 'bb_02', brand: '巴比馒头', category: '包点', name: '鲜肉包', kcal: 240, protein: 9, fat: 10, carbs: 28, unit: '个', est: true },
    { id: 'bb_03', brand: '巴比馒头', category: '包点', name: '酱肉包', kcal: 260, protein: 10, fat: 12, carbs: 28, unit: '个', est: true },
    { id: 'bb_04', brand: '巴比馒头', category: '包点', name: '酸豆角肉包', kcal: 245, protein: 9, fat: 10, carbs: 29, unit: '个', est: true },
    { id: 'bb_05', brand: '巴比馒头', category: '包点', name: '奥尔良鸡肉包', kcal: 254, protein: 12, fat: 9, carbs: 30, unit: '个', est: true },
    { id: 'bb_06', brand: '巴比馒头', category: '包点', name: '秘制叉烧包', kcal: 277, protein: 10, fat: 10, carbs: 36, unit: '个', est: true },
    { id: 'bb_07', brand: '巴比馒头', category: '包点', name: '爆汁流沙包', kcal: 221, protein: 6, fat: 8, carbs: 31, unit: '个', est: true },
    { id: 'bb_08', brand: '巴比馒头', category: '包点', name: '青菜香菇包', kcal: 180, protein: 6, fat: 6, carbs: 26, unit: '个', est: true },
    { id: 'bb_09', brand: '巴比馒头', category: '包点', name: '豆沙包', kcal: 280, protein: 6, fat: 7, carbs: 48, unit: '个', est: true },
    { id: 'bb_10', brand: '巴比馒头', category: '包点', name: '奶黄包', kcal: 290, protein: 7, fat: 10, carbs: 42, unit: '个', est: true },
    { id: 'bb_11', brand: '巴比馒头', category: '包点', name: '白馒头', kcal: 120, protein: 4, fat: 1, carbs: 24, unit: '个', est: true },
    { id: 'bb_12', brand: '巴比馒头', category: '包点', name: '全麦馒头', kcal: 140, protein: 5, fat: 1, carbs: 28, unit: '个', est: true },
    { id: 'bb_13', brand: '巴比馒头', category: '包点', name: '糯米鲜肉烧卖', kcal: 173, protein: 7, fat: 5, carbs: 25, unit: '个', est: true },
    { id: 'bb_14', brand: '巴比馒头', category: '饮品', name: '无糖豆浆', kcal: 40, protein: 3, fat: 1.5, carbs: 2, unit: '杯', est: true },
    { id: 'bb_15', brand: '巴比馒头', category: '基础食材', name: '水煮蛋', kcal: 75, protein: 6.5, fat: 5, carbs: 0.5, unit: '个', est: false },
    { id: 'bb_16', brand: '巴比馒头', category: '基础食材', name: '茶叶蛋', kcal: 80, protein: 6.5, fat: 5, carbs: 1, unit: '个', est: true },

    // ========== 瑞幸（热量为官网大杯/不另外加糖数据，三大营养素为估算） ==========
    { id: 'lk_01', brand: '瑞幸', category: '饮品', name: '标准美式', kcal: 11, protein: 0, fat: 0, carbs: 2, unit: '大杯', est: false, tip: '官网 11 kcal / 咖啡因 164.3mg' },
    { id: 'lk_02', brand: '瑞幸', category: '饮品', name: '加浓美式', kcal: 14, protein: 0, fat: 0, carbs: 3, unit: '大杯', est: false, tip: '官网 14 kcal / 咖啡因 198.9mg' },
    { id: 'lk_03', brand: '瑞幸', category: '饮品', name: '橙 C 美式', kcal: 122, protein: 1, fat: 0, carbs: 29, unit: '大杯', est: false },
    { id: 'lk_04', brand: '瑞幸', category: '饮品', name: '苹果 C 美式', kcal: 131, protein: 0, fat: 0, carbs: 31, unit: '大杯', est: false },
    { id: 'lk_05', brand: '瑞幸', category: '饮品', name: '柚 C 美式', kcal: 137, protein: 0, fat: 0, carbs: 33, unit: '大杯', est: false },
    { id: 'lk_06', brand: '瑞幸', category: '饮品', name: '柠 C 气泡美式', kcal: 83, protein: 0, fat: 0, carbs: 20, unit: '大杯', est: false },
    { id: 'lk_07', brand: '瑞幸', category: '饮品', name: '鲜切柠 C 美式', kcal: 112, protein: 0, fat: 0, carbs: 27, unit: '超大杯', est: false },
    { id: 'lk_08', brand: '瑞幸', category: '饮品', name: '乳酸菌美式', kcal: 106, protein: 2, fat: 1, carbs: 23, unit: '大杯', est: false },
    { id: 'lk_09', brand: '瑞幸', category: '饮品', name: '小黄油美式', kcal: 173, protein: 2, fat: 7, carbs: 25, unit: '大杯', est: false },
    { id: 'lk_10', brand: '瑞幸', category: '饮品', name: '生椰拿铁', kcal: 179, protein: 3, fat: 9, carbs: 21, unit: '大杯', est: false },
    { id: 'lk_11', brand: '瑞幸', category: '饮品', name: '茉莉花香拿铁', kcal: 76, protein: 4, fat: 2, carbs: 10, unit: '大杯', est: false, tip: '官网标注健身友好' },
    { id: 'lk_12', brand: '瑞幸', category: '饮品', name: '轻椰茉莉拿铁', kcal: 120, protein: 2, fat: 5, carbs: 16, unit: '大杯', est: false, tip: '官网标注健身友好' },
    { id: 'lk_13', brand: '瑞幸', category: '饮品', name: '拿铁', kcal: 268, protein: 12, fat: 13, carbs: 24, unit: '大杯', est: false },
    { id: 'lk_14', brand: '瑞幸', category: '饮品', name: '小黄油拿铁', kcal: 250, protein: 5, fat: 12, carbs: 30, unit: '大杯', est: false },
    { id: 'lk_15', brand: '瑞幸', category: '饮品', name: '丝绒拿铁', kcal: 376, protein: 8, fat: 20, carbs: 40, unit: '大杯', est: false },
    { id: 'lk_16', brand: '瑞幸', category: '饮品', name: '生椰杨枝甘露', kcal: 176, protein: 2, fat: 6, carbs: 28, unit: '大杯', est: false },
    { id: 'lk_17', brand: '瑞幸', category: '饮品', name: '泰奶鸳鸯拿铁', kcal: 320, protein: 6.5, fat: 15, carbs: 40, unit: '大杯', est: true },

    // ========== 沙县小吃 ==========
    { id: 'sx_01', brand: '沙县', category: '便当主食', name: '鸡腿饭（整份）', kcal: 720, protein: 42, fat: 24, carbs: 82, unit: '份', est: true, tip: '含整碗米饭、卤鸡腿、卤蛋、豆干、青菜' },
    { id: 'sx_02', brand: '沙县', category: '便当主食', name: '鸡腿饭（去皮+半碗饭）', kcal: 460, protein: 38, fat: 13, carbs: 52, unit: '份', est: true, tip: '减脂推荐吃法' },
    { id: 'sx_03', brand: '沙县', category: '便当主食', name: '鸭腿饭（整份）', kcal: 780, protein: 40, fat: 30, carbs: 82, unit: '份', est: true },
    { id: 'sx_04', brand: '沙县', category: '便当主食', name: '鸭腿饭（去皮+半碗饭）', kcal: 520, protein: 36, fat: 18, carbs: 52, unit: '份', est: true },
    { id: 'sx_05', brand: '沙县', category: '便当主食', name: '红烧牛腩饭', kcal: 650, protein: 30, fat: 22, carbs: 80, unit: '份', est: true },
    { id: 'sx_06', brand: '沙县', category: '便当主食', name: '大排饭', kcal: 680, protein: 35, fat: 24, carbs: 78, unit: '份', est: true },
    { id: 'sx_07', brand: '沙县', category: '便当主食', name: '鸡腿面', kcal: 420, protein: 25, fat: 12, carbs: 55, unit: '份', est: true },
    { id: 'sx_08', brand: '沙县', category: '便当主食', name: '猪肚米线', kcal: 605, protein: 28, fat: 18, carbs: 78, unit: '份', est: true },
    { id: 'sx_09', brand: '沙县', category: '便当主食', name: '干拌面', kcal: 467, protein: 14, fat: 14, carbs: 68, unit: '份', est: true },
    { id: 'sx_10', brand: '沙县', category: '便当主食', name: '炒米粉', kcal: 609, protein: 15, fat: 22, carbs: 86, unit: '份', est: true },
    { id: 'sx_11', brand: '沙县', category: '小吃加餐', name: '卤鸡腿（带皮）', kcal: 153, protein: 18, fat: 8, carbs: 1, unit: '个', est: true },
    { id: 'sx_12', brand: '沙县', category: '小吃加餐', name: '卤鸡腿（去皮）', kcal: 105, protein: 17, fat: 3.5, carbs: 0, unit: '个', est: true },
    { id: 'sx_13', brand: '沙县', category: '小吃加餐', name: '卤鸭腿（带皮）', kcal: 255, protein: 24, fat: 16, carbs: 1, unit: '个', est: true },
    { id: 'sx_14', brand: '沙县', category: '小吃加餐', name: '卤鸭腿（去皮）', kcal: 180, protein: 23, fat: 9, carbs: 0, unit: '个', est: true },
    { id: 'sx_15', brand: '沙县', category: '小吃加餐', name: '卤蛋', kcal: 70, protein: 6, fat: 4.5, carbs: 1, unit: '个', est: true },
    { id: 'sx_16', brand: '沙县', category: '小吃加餐', name: '香干 / 豆干', kcal: 45, protein: 5, fat: 2, carbs: 2, unit: '片', est: true },
    { id: 'sx_17', brand: '沙县', category: '小吃加餐', name: '豆腐泡', kcal: 100, protein: 7, fat: 6, carbs: 3, unit: '份', est: true },
    { id: 'sx_18', brand: '沙县', category: '小吃加餐', name: '烤肠', kcal: 128, protein: 6, fat: 10, carbs: 3, unit: '根', est: true },
    { id: 'sx_19', brand: '沙县', category: '小吃加餐', name: '清炒青菜', kcal: 33, protein: 1.5, fat: 2, carbs: 3, unit: '份', est: true },
    { id: 'sx_20', brand: '沙县', category: '小吃加餐', name: '炒土豆丝', kcal: 69, protein: 1.5, fat: 3, carbs: 10, unit: '份', est: true },
    { id: 'sx_21', brand: '沙县', category: '基础食材', name: '米饭（小碗 200g）', kcal: 255, protein: 5, fat: 0.5, carbs: 57, unit: '碗', est: true },
    { id: 'sx_22', brand: '沙县', category: '包点', name: '蒸饺', kcal: 49, protein: 2.5, fat: 2, carbs: 5, unit: '个', est: true },
    { id: 'sx_23', brand: '沙县', category: '包点', name: '蒸饺（一笼 16 个）', kcal: 784, protein: 40, fat: 32, carbs: 80, unit: '笼', est: true },
    { id: 'sx_24', brand: '沙县', category: '包点', name: '汤云吞', kcal: 465, protein: 20, fat: 14, carbs: 62, unit: '份', est: true },
    { id: 'sx_25', brand: '沙县', category: '包点', name: '麻酱拌云吞', kcal: 427, protein: 18, fat: 18, carbs: 50, unit: '份', est: true },

    // ========== 基础食材 / 自制 ==========
    { id: 'bs_01', brand: '基础食材', category: '基础食材', name: '水煮蛋', kcal: 75, protein: 6.5, fat: 5, carbs: 0.5, unit: '个', est: false },
    { id: 'bs_02', brand: '基础食材', category: '基础食材', name: '蛋白粉（1 勺约 30g）', kcal: 118, protein: 23, fat: 1.5, carbs: 3, unit: '勺', est: true, tip: '运动后补充，常见 whey 蛋白粉' },
    { id: 'bs_03', brand: '基础食材', category: '基础食材', name: '纯牛奶（全脂 400ml）', kcal: 256, protein: 13, fat: 13, carbs: 20, unit: '400ml', est: true },
    { id: 'bs_04', brand: '基础食材', category: '基础食材', name: '空气炸锅烤牛奶（400ml 全脂）', kcal: 256, protein: 13, fat: 13, carbs: 20, unit: '份', est: true, tip: '仅加热蒸发水分，不加糖则热量与纯牛奶相同' },
    { id: 'bs_05', brand: '基础食材', category: '基础食材', name: '纯牛奶（全脂 250ml）', kcal: 160, protein: 8, fat: 8, carbs: 12, unit: '盒', est: true },
    { id: 'bs_06', brand: '基础食材', category: '基础食材', name: '纯牛奶（低脂 250ml）', kcal: 115, protein: 8, fat: 4, carbs: 12, unit: '盒', est: true },
    { id: 'bs_07', brand: '基础食材', category: '基础食材', name: '白米饭（一碗 150g）', kcal: 174, protein: 4, fat: 0.4, carbs: 39, unit: '碗', est: true },
    { id: 'bs_08', brand: '基础食材', category: '基础食材', name: '白米饭（200g）', kcal: 232, protein: 5, fat: 0.6, carbs: 52, unit: '碗', est: true },
    { id: 'bs_09', brand: '基础食材', category: '基础食材', name: '家常炒青菜（少油）', kcal: 80, protein: 2, fat: 5, carbs: 6, unit: '盘', est: true },
    { id: 'bs_10', brand: '基础食材', category: '基础食材', name: '家常炒肉菜（一盘）', kcal: 260, protein: 22, fat: 16, carbs: 6, unit: '盘', est: true },
    { id: 'bs_11', brand: '基础食材', category: '小吃加餐', name: '无糖酸奶', kcal: 70, protein: 4, fat: 3, carbs: 6, unit: '杯', est: true },
    { id: 'bs_12', brand: '基础食材', category: '小吃加餐', name: '香蕉', kcal: 90, protein: 1, fat: 0.3, carbs: 23, unit: '根', est: false },
    { id: 'bs_13', brand: '基础食材', category: '小吃加餐', name: '苹果', kcal: 95, protein: 0.5, fat: 0.3, carbs: 25, unit: '个', est: false },
];

const BRAND_ICONS = {
    '罗森': '/assets/brand/lawson.png',
    '芭比馒头': '/assets/brand/babi.png',
    '瑞幸': '/assets/brand/luckin.png',
    '沙县': '/assets/brand/shaxian.png',
    '基础食材': '/assets/brand/basic.png',
    '自定义': '/assets/brand/basic.png',
};

const BRAND_COLORS = {
    '罗森': '#1E5AA8',
    '芭比馒头': '#E68A2E',
    '瑞幸': '#153A8A',
    '沙县': '#CF4636',
    '基础食材': '#2F7D57',
    '自定义': '#2F7D57',
};

const IMPORT_BRANDS = ['罗森', '芭比馒头', '瑞幸', '沙县', '基础食材', '自定义'];

// 拍照识别失败时的一键常见饮品快捷选择（含电解质水、无糖茶、运动饮料等）
const QUICK_DRINKS = FOODS.filter(function (item) {
    return ['ls_49', 'ls_50', 'ls_51', 'ls_54', 'ls_55', 'ls_56', 'ls_57', 'bs_03'].indexOf(item.id) >= 0;
}).map(function (item) {
    return {
        id: item.id,
        name: item.name,
        brand: item.brand,
        kcal: item.kcal,
        protein: item.protein,
        fat: item.fat,
        carbs: item.carbs,
        kcalText: String(item.kcal),
        proteinText: String(item.protein),
        fatText: String(item.fat),
        carbsText: String(item.carbs),
    };
});

function iconOf(brand) {
    return BRAND_ICONS[brand] || '/assets/brand/basic.png';
}

function adaptCustomFood(row) {
    return {
        id: 'cf_' + row.id,
        brand: row.brand || '自定义',
        category: row.category || '自定义',
        name: row.name,
        kcal: Number(row.kcal || 0),
        protein: Number(row.protein || 0),
        fat: Number(row.fat || 0),
        carbs: Number(row.carbs || 0),
        unit: row.unit || '份',
        est: true,
        custom: true,
        tip: '我的导入菜品',
    };
}

function queryFoods(brand, category, keyword, customRows) {
    const kw = (keyword || '').trim().toLowerCase();
    const custom = Array.isArray(customRows) ? customRows.map(adaptCustomFood) : [];
    const all = custom.concat(FOODS);
    return all.filter(function (item) {
        if (brand && brand !== '全部' && item.brand !== brand) return false;
        if (category && category !== '全部' && item.category !== category) return false;
        if (kw && item.name.toLowerCase().indexOf(kw) === -1 && item.brand.toLowerCase().indexOf(kw) === -1) return false;
        return true;
    });
}

module.exports = {
    BRANDS,
    CATEGORIES,
    IMPORT_BRANDS,
    BRAND_ICONS,
    BRAND_COLORS,
    FOODS,
    QUICK_DRINKS,
    iconOf,
    adaptCustomFood,
    queryFoods,
};

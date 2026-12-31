// 小程序静态校验：JS / JSON / WXML / WXSS 语法、页面与组件引用、主题与深色配置、
// 依赖版本钉死、敏感凭据扫描与主包体积检查。运行：node tools/validate.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', 'miniprogram_npm', '.workbuddy', 'tools']);
const PACKAGE_LIMIT = 2 * 1024 * 1024;
const TEXT_EXT = new Set(['.js', '.json', '.wxml', '.wxss', '.md']);

const errors = [];
const stats = { js: 0, json: 0, wxml: 0, wxss: 0, files: 0, bytes: 0 };

function rel(file) {
    return path.relative(ROOT, file).replace(/\\/g, '/');
}

function walk(dir, onFile) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (!SKIP_DIRS.has(entry.name)) walk(full, onFile);
            continue;
        }
        onFile(full);
    }
}

function checkJs(file, source) {
    stats.js += 1;
    try {
        new vm.Script(source, { filename: rel(file) });
    } catch (error) {
        errors.push(`${rel(file)} JS 语法错误：${error.message}`);
    }
}

function checkJson(file, source) {
    stats.json += 1;
    try {
        const parsed = JSON.parse(source);
        return parsed;
    } catch (error) {
        errors.push(`${rel(file)} JSON 格式错误：${error.message}`);
        return null;
    }
}

function checkWxml(file, source) {
    stats.wxml += 1;
    const clean = source.replace(/<!--[\s\S]*?-->/g, '');
    const stack = [];
    let i = 0;
    let line = 1;
    while (i < clean.length) {
        const ch = clean[i];
        if (ch === '\n') { line += 1; i += 1; continue; }
        if (ch !== '<') { i += 1; continue; }
        if (clean.slice(i, i + 2) === '</') {
            const end = clean.indexOf('>', i + 2);
            if (end === -1) {
                errors.push(`${rel(file)}:${line} 缺少闭合的 >`);
                break;
            }
            const name = clean.slice(i + 2, end).trim();
            const top = stack.pop();
            if (!top) errors.push(`${rel(file)}:${line} 多余的闭合标签 </${name}>`);
            else if (top.name !== name) errors.push(`${rel(file)}:${line} 标签 </${name}> 与 <${top.name}> 不匹配`);
            i = end + 1;
            continue;
        }
        const match = /^<([A-Za-z_][\w-]*)/.exec(clean.slice(i));
        if (!match) { i += 1; continue; }
        const name = match[1];
        const startLine = line;
        let j = i + match[0].length;
        let quote = '';
        let braces = 0;
        let selfClosing = false;
        while (j < clean.length) {
            const c = clean[j];
            if (c === '\n') line += 1;
            if (braces > 0) {
                if (clean.slice(j, j + 2) === '}}') { braces -= 1; j += 2; continue; }
                if (clean.slice(j, j + 2) === '{{') braces += 1;
                j += 1;
                continue;
            }
            if (quote) {
                if (c === quote) quote = '';
                j += 1;
                continue;
            }
            if (clean.slice(j, j + 2) === '{{') { braces += 1; j += 2; continue; }
            if (c === '"' || c === "'") { quote = c; j += 1; continue; }
            if (c === '>') {
                selfClosing = clean[j - 1] === '/';
                j += 1;
                break;
            }
            j += 1;
        }
        if (!selfClosing) stack.push({ name, line: startLine });
        i = j;
    }
    for (const item of stack) {
        errors.push(`${rel(file)}:${item.line} 未闭合标签 <${item.name}>`);
    }
}

function checkWxss(file, source) {
    stats.wxss += 1;
    const clean = source.replace(/\/\*[\s\S]*?\*\//g, '');
    let depth = 0;
    let quote = '';
    for (let i = 0; i < clean.length; i += 1) {
        const c = clean[i];
        if (quote) {
            if (c === quote && clean[i - 1] !== '\\') quote = '';
            continue;
        }
        if (c === '"' || c === "'") { quote = c; continue; }
        if (c === '{') depth += 1;
        else if (c === '}') {
            depth -= 1;
            if (depth < 0) {
                errors.push(`${rel(file)} WXSS 存在多余的 }`);
                return;
            }
        }
    }
    if (depth !== 0) errors.push(`${rel(file)} WXSS 花括号未闭合（差 ${depth} 个 }）`);
}

const SECRET_PATTERNS = [
    /AppSecret\s*[:=]\s*['"]/i,
    /(?:client_secret|private_key)\s*[:=]\s*['"]/i,
    /\bsk_(?:live|test)[A-Za-z0-9_]*\b/,
    /Bearer\s+[A-Za-z0-9._-]{20,}/,
];

function checkSecrets(file, source) {
    for (const pattern of SECRET_PATTERNS) {
        if (pattern.test(source)) errors.push(`${rel(file)} 疑似包含密钥，请移除后再提交`);
    }
}

const jsonCache = new Map();
walk(ROOT, (file) => {
    const ext = path.extname(file);
    const source = fs.readFileSync(file, 'utf8');
    stats.files += 1;
    stats.bytes += fs.statSync(file).size;
    if (ext === '.js') checkJs(file, source);
    else if (ext === '.json') jsonCache.set(rel(file), checkJson(file, source));
    else if (ext === '.wxml') checkWxml(file, source);
    else if (ext === '.wxss') checkWxss(file, source);
    if (TEXT_EXT.has(ext)) checkSecrets(file, source);
});

// 主包体积（排除 packOptions.ignore 的目录与开发文件）
const packIgnore = new Set(['.git', 'node_modules', 'miniprogram_npm', '.workbuddy', 'tools']);
const packIgnoredFiles = new Set(['package-lock.json', 'package.json', '.gitignore']);
let packBytes = 0;
walk(ROOT, (file) => {
    if (rel(file).split('/').some((p) => packIgnore.has(p))) return;
    if (packIgnoredFiles.has(path.basename(file))) return;
    if (path.basename(file).startsWith('.wbapp_') && file.endsWith('.privacy.json')) return;
    packBytes += fs.statSync(file).size;
});
if (packBytes > PACKAGE_LIMIT) errors.push(`主包体积 ${(packBytes / 1024 / 1024).toFixed(2)} MB 超过 2 MB 限制`);

const appJson = jsonCache.get('app.json');
const themeJson = jsonCache.get('theme.json');
const projectConfig = jsonCache.get('project.config.json');
const pkgJson = jsonCache.get('package.json');
const lockJson = jsonCache.get('package-lock.json');

if (appJson) {
    if (!Array.isArray(appJson.pages) || appJson.pages.length === 0) errors.push('app.json 缺少 pages');
    else {
        for (const page of appJson.pages) {
            for (const ext of ['.js', '.json', '.wxml', '.wxss']) {
                if (!fs.existsSync(path.join(ROOT, page + ext))) errors.push(`页面文件缺失：${page}${ext}`);
            }
        }
    }
    if (appJson.lazyCodeLoading !== 'requiredComponents') errors.push('app.json 未开启 lazyCodeLoading: requiredComponents');
    if (appJson.darkmode !== true) errors.push('app.json 未开启 darkmode');
    if (appJson.themeLocation !== 'theme.json') errors.push('app.json 未指定 theme.json');
    if (!appJson.tabBar || appJson.tabBar.custom !== true) errors.push('app.json 未启用自定义 tabBar');
    if (appJson.tabBar && Array.isArray(appJson.tabBar.list) && appJson.tabBar.list.length !== 5) {
        errors.push('app.json tabBar 应为 5 个 tab 页');
    }
    if (appJson.subpackages || appJson.subPackages) errors.push('app.json 不应包含分包配置');
}
if (themeJson) {
    for (const mode of ['light', 'dark']) {
        const theme = themeJson[mode] || {};
        for (const key of ['navBgColor', 'bgColor', 'tabBgColor']) {
            if (theme[key] !== '#121316') errors.push(`theme.json ${mode}.${key} 应为 #121316`);
        }
        if (theme.tabBorderStyle !== 'black') errors.push(`theme.json ${mode}.tabBorderStyle 应为 black`);
    }
}
if (projectConfig && projectConfig.appid === 'touristappid') {
    errors.push('project.config.json 仍为 touristappid');
}
if (pkgJson && pkgJson.dependencies) {
    for (const [name, version] of Object.entries(pkgJson.dependencies)) {
        if (/^[\^~*]|^dev$|^latest$/i.test(version)) errors.push(`依赖 ${name} 未钉死版本：${version}`);
        const locked = lockJson && lockJson.packages && lockJson.packages[''] &&
            lockJson.packages[''].dependencies && lockJson.packages[''].dependencies[name];
        if (locked && locked !== version) errors.push(`package-lock.json 与 package.json 版本不一致：${name}`);
    }
}

// 校验 usingComponents 路径是否存在
for (const [jsonRel, parsed] of jsonCache.entries()) {
    if (!parsed || !parsed.usingComponents) continue;
    const dir = path.dirname(path.join(ROOT, jsonRel));
    for (const [name, target] of Object.entries(parsed.usingComponents)) {
        const resolved = target.startsWith('/')
            ? path.join(ROOT, target.slice(1))
            : path.resolve(dir, target);
        if (!fs.existsSync(resolved + '.json') || !fs.existsSync(resolved + '.js')) {
            errors.push(`${jsonRel} 组件 ${name} 路径不存在：${target}`);
        }
    }
}

console.log('静态校验结果');
console.log(`  文件：${stats.files}（JS ${stats.js} / JSON ${stats.json} / WXML ${stats.wxml} / WXSS ${stats.wxss}）`);
console.log(`  主包体积：${(packBytes / 1024 / 1024).toFixed(2)} MB / 2.00 MB`);
if (errors.length > 0) {
    console.error(`  失败：${errors.length} 项`);
    errors.forEach((e) => console.error('  ✗ ' + e));
    process.exit(1);
}
console.log('  通过：语法、配置、依赖、密钥扫描与体积检查均正常');

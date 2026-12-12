'use strict';

/**
 * 图片 OCR 封装：调用 Windows 自带的 OCR 引擎（见 tools/ocr.ps1）。
 * 为什么走子进程：Node 没有内置 OCR，而系统引擎已经装好中文语言包。
 * 为什么用文件传结果：沙箱禁止给子进程开管道（stdio: 'pipe' 会 EPERM）。
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const SCRIPT = path.join(__dirname, '..', 'tools', 'ocr.ps1');
const TIMEOUT_MS = 30000;

/** 把 OCR 结果整理成可读文本：去掉汉字之间被插入的空格、统一全角标点 */
function normalizeOcrText(text) {
  let s = String(text || '').replace(/\r/g, '');
  s = s.replace(/\uFF05/g, '%'); // ％
  s = s.replace(/[ \t]+/g, ' ');
  // 汉字、中文标点两侧的空格去掉（OCR 习惯逐字加空格）
  s = s.replace(/([^\x00-\x7F])[ \t]+/g, '$1');
  s = s.replace(/[ \t]+([^\x00-\x7F])/g, '$1');
  // OCR 常把整段压成一行，在已知字段名前面断行，解析时才能按行截断
  s = s.replace(
    /(年度歌手|年度歌曲|年度歌单|年度关键词|曲风|深夜听歌占比|夜宵订单占比|外卖订单数|听歌时长|连续学习|学习语言|最常点|最常看|观看时长)/g,
    '\n$1'
  );
  s = s.replace(/\n{2,}/g, '\n');
  return s.trim();
}

function ocrWindows(imagePath) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(SCRIPT)) {
      reject(new Error('缺少 OCR 脚本 tools/ocr.ps1'));
      return;
    }

    const outPath = `${imagePath}.ocr.txt`;
    let settled = false;

    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, imagePath, outPath],
      { stdio: 'ignore', windowsHide: true }
    );

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill();
      } catch {
        /* 忽略 */
      }
      fs.unlink(outPath, () => {});
      reject(new Error('图片识别超时，换一张小一点的图试试'));
    }, TIMEOUT_MS);

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fs.unlink(outPath, () => {});
      reject(new Error(`无法启动识别程序：${err.message}`));
    });

    child.on('exit', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      let raw = '';
      try {
        raw = fs.readFileSync(outPath, 'utf8');
      } catch {
        /* 输出文件不存在时按失败处理 */
      }
      fs.unlink(outPath, () => {});

      if (code !== 0 || /^OCR_FAILED:/.test(raw.trim())) {
        const detail = raw.replace(/^OCR_FAILED:\s*/, '').trim();
        reject(new Error(detail === 'no OCR language pack installed' ? '这台电脑没有安装中文 OCR 语言包' : '图片识别失败，可以手动填写'));
        return;
      }
      resolve(normalizeOcrText(raw));
    });
  });
}

/** Linux / 容器里用 tesseract（Dockerfile 里已经装好中文包） */
function ocrLinux(imagePath) {
  return new Promise((resolve, reject) => {
    const child = spawn('tesseract', [imagePath, 'stdout', '-l', 'chi_sim', '--psm', '6'], {
      stdio: ['ignore', 'pipe', 'ignore'],
    });

    let raw = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill();
      } catch {
        /* 忽略 */
      }
      reject(new Error('图片识别超时，换一张小一点的图试试'));
    }, TIMEOUT_MS);

    child.stdout.on('data', (chunk) => {
      raw += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`服务器没有装好图片识别（${err.message}）。Linux 上请安装 tesseract-ocr 与中文语言包`));
    });

    child.on('exit', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0 || !raw.trim()) {
        reject(new Error('图片识别失败，可以手动填写'));
        return;
      }
      resolve(normalizeOcrText(raw));
    });
  });
}

function ocrImage(imagePath) {
  if (process.platform === 'win32') return ocrWindows(imagePath);
  if (process.platform === 'linux') return ocrLinux(imagePath);
  return Promise.reject(new Error('当前系统不支持本地图片识别'));
}

module.exports = { ocrImage, normalizeOcrText };

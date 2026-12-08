// Import points from .txt or .docx: each line or bullet becomes a point.
const fs = require('fs');
const path = require('path');

function linesToPoints(text) {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•▪◦·‣–—]|\d+[.)]|[a-zA-Z][.)]|\[[ xX]?\])\s+/, '').trim())
    .filter(Boolean);
}

async function importFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  let text;
  if (ext === '.docx') {
    const mammoth = require('mammoth');
    const res = await mammoth.extractRawText({ path: filePath });
    text = res.value;
  } else {
    text = fs.readFileSync(filePath, 'utf8');
  }
  return { title: path.basename(filePath, ext), points: linesToPoints(text) };
}

module.exports = { importFile, linesToPoints };

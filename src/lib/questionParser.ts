import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import type { OptionKey, ParsedQuestionDraft } from '../types/cbt';

function makeTempId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function normalizeAnswer(raw: string): OptionKey | null {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-D]/g, '');
  if (cleaned === 'A' || cleaned === 'B' || cleaned === 'C' || cleaned === 'D') {
    return cleaned;
  }
  const first = raw.trim().toUpperCase().charAt(0);
  if (first === 'A' || first === 'B' || first === 'C' || first === 'D') {
    return first;
  }
  return null;
}

export function parseQuestionsFromText(rawText: string): {
  questions: ParsedQuestionDraft[];
  warnings: string[];
} {
  const warnings: string[] = [];
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) {
    return { questions: [], warnings: ['No text content found to parse.'] };
  }

  // Try structured block format first:
  // 1. Question text
  // A) Option A   (or A. Option A)
  // B) Option B
  // C) Option C
  // D) Option D
  // Answer: B     (or Ans: B / Correct: B)
  const lines = normalized.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);
  const blockQuestions: ParsedQuestionDraft[] = [];

  let currentQuestionLines: string[] = [];
  let optA = '';
  let optB = '';
  let optC = '';
  let optD = '';
  let ans: OptionKey | null = null;

  const flushBlock = (lineRef: number) => {
    const qText = currentQuestionLines
      .join(' ')
      .replace(/^(?:Q(?:uestion)?\s*\d+|\d+)\s*[.):\-]\s*/i, '')
      .trim();
    if (qText && optA && optB && optC && optD && ans) {
      blockQuestions.push({
        tempId: makeTempId(),
        question_text: qText,
        option_a: optA,
        option_b: optB,
        option_c: optC,
        option_d: optD,
        correct_option: ans,
      });
    } else if (currentQuestionLines.length > 0 || optA || optB || optC || optD) {
      warnings.push(`Skipped incomplete question near item ${blockQuestions.length + 1} (line ~${lineRef}).`);
    }
    currentQuestionLines = [];
    optA = '';
    optB = '';
    optC = '';
    optD = '';
    ans = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const ansMatch = line.match(/^(?:answer|ans|correct(?:\s*answer|\s*option)?)\s*[:=\-]\s*([A-Da-d])/i);
    if (ansMatch) {
      ans = ansMatch[1].toUpperCase() as OptionKey;
      flushBlock(i + 1);
      continue;
    }

    const optMatch = line.match(/^([A-Da-d])\s*[.):\-]\s+(.+)$/);
    if (optMatch) {
      const letter = optMatch[1].toUpperCase();
      const value = optMatch[2].trim();
      if (letter === 'A') optA = value;
      else if (letter === 'B') optB = value;
      else if (letter === 'C') optC = value;
      else if (letter === 'D') optD = value;
      continue;
    }

    // Inline tab or pipe delimited line: Question | A | B | C | D | Answer
    if ((line.includes('|') || line.includes('\t')) && !optA && currentQuestionLines.length === 0) {
      const sep = line.includes('\t') ? '\t' : '|';
      const parts = line.split(sep).map((p) => p.trim());
      if (parts.length >= 6) {
        const parsedAns = normalizeAnswer(parts[5]);
        if (parts[0] && parts[1] && parts[2] && parts[3] && parts[4] && parsedAns) {
          blockQuestions.push({
            tempId: makeTempId(),
            question_text: parts[0],
            option_a: parts[1],
            option_b: parts[2],
            option_c: parts[3],
            option_d: parts[4],
            correct_option: parsedAns,
          });
          continue;
        }
      }
    }

    // If we already collected options A..D without an explicit Answer line and hit a new numbered question
    if (optA && optB && optC && optD && /^(?:Q(?:uestion)?\s*\d+|\d+)\s*[.):\-]\s*/i.test(line)) {
      flushBlock(i + 1);
    }

    if (!optA) {
      currentQuestionLines.push(line);
    }
  }

  if (currentQuestionLines.length > 0 || optA || optB || optC || optD) {
    flushBlock(lines.length);
  }

  return { questions: blockQuestions, warnings };
}

function parseSpreadsheetRows(rows: string[][]): {
  questions: ParsedQuestionDraft[];
  warnings: string[];
} {
  const questions: ParsedQuestionDraft[] = [];
  const warnings: string[] = [];

  if (rows.length === 0) {
    return { questions, warnings: ['Spreadsheet is empty.'] };
  }

  // Detect header row
  const firstRowLower = rows[0].map((c) => String(c || '').trim().toLowerCase());
  const hasHeader =
    firstRowLower.some((c) => c.includes('question')) &&
    firstRowLower.some((c) => c.includes('answer') || c.includes('correct') || c === 'a' || c.includes('option_a'));

  let qIdx = 0;
  let aIdx = 1;
  let bIdx = 2;
  let cIdx = 3;
  let dIdx = 4;
  let ansIdx = 5;
  let startRow = 0;

  if (hasHeader) {
    startRow = 1;
    const findCol = (patterns: string[], fallback: number) => {
      const idx = firstRowLower.findIndex((h) => patterns.some((p) => h === p || h.includes(p)));
      return idx >= 0 ? idx : fallback;
    };
    qIdx = findCol(['question_text', 'question', 'prompt'], 0);
    aIdx = findCol(['option_a', 'option a', 'a'], 1);
    bIdx = findCol(['option_b', 'option b', 'b'], 2);
    cIdx = findCol(['option_c', 'option c', 'c'], 3);
    dIdx = findCol(['option_d', 'option d', 'd'], 4);
    ansIdx = findCol(['correct_option', 'correct_answer', 'correct', 'answer', 'ans'], 5);
  }

  for (let i = startRow; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((cell) => !String(cell || '').trim())) continue;

    const qText = String(row[qIdx] || '').trim();
    const optA = String(row[aIdx] || '').trim();
    const optB = String(row[bIdx] || '').trim();
    const optC = String(row[cIdx] || '').trim();
    const optD = String(row[dIdx] || '').trim();
    const ans = normalizeAnswer(String(row[ansIdx] || ''));

    if (qText && optA && optB && optC && optD && ans) {
      questions.push({
        tempId: makeTempId(),
        question_text: qText,
        option_a: optA,
        option_b: optB,
        option_c: optC,
        option_d: optD,
        correct_option: ans,
      });
    } else {
      warnings.push(`Row ${i + 1} skipped: requires Question, Options A–D, and Correct Answer (A–D).`);
    }
  }

  return { questions, warnings };
}

export async function parseQuestionsFromFile(file: File): Promise<{
  questions: ParsedQuestionDraft[];
  warnings: string[];
}> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'txt') {
    const text = await file.text();
    return parseQuestionsFromText(text);
  }

  if (ext === 'csv' || ext === 'xlsx' || ext === 'xls') {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      return { questions: [], warnings: ['No worksheet found in uploaded file.'] };
    }
    const sheet = workbook.Sheets[firstSheetName];
    const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, defval: '' });
    return parseSpreadsheetRows(rows);
  }

  if (ext === 'docx') {
    const buffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    return parseQuestionsFromText(result.value || '');
  }

  return {
    questions: [],
    warnings: ['Unsupported file format. Upload .csv, .xlsx, .xls, .docx, or .txt.'],
  };
}

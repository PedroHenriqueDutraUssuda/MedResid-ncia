import * as XLSX from 'xlsx';
import type {
  ClinicalNote,
  CustomTopicBox,
  DifficultyLevel,
  Flashcard,
  MedicalQuestion,
  QuestionAttempt,
  SimuladoResult,
  SpecialtyId,
  StudyActivityEntry,
  StudySession,
  StudyTask,
  UserStudyProfile,
} from '../types/study';
import {
  DATE_PATTERN,
  FIELD_LIMITS,
  SPECIALTY_MAP,
  VALID_SPECIALTY_IDS,
  formatStudyDurationPtBr,
  getLocalDateString,
  isQuestionPendingError,
  resolveFlashcardSubarea,
  resolveQuestionLessonTopic,
  resolveQuestionSubarea,
  resolveTaskScheduledDate,
  validateFlashcardInput,
  validateQuestionInput,
  type QuestionDraftInput,
} from './studyEngine';
import type { LocalWorkspaceState } from '../lib/studyStorage';

export interface FlashcardDraftInput {
  front: string;
  back: string;
  specialty: SpecialtyId;
  subarea: string;
  topic: string;
}

export interface RawExamImportDefaults {
  institution: string;
  year: number;
  specialty: SpecialtyId;
  subarea: string;
  subtopic: string;
  difficulty: DifficultyLevel;
}

export interface FlashcardImportDefaults {
  specialty: SpecialtyId;
  subarea: string;
  topic: string;
}

const SPECIALTY_ALIASES: Record<string, SpecialtyId> = {
  clinica_medica: 'clinica_medica',
  'clinica medica': 'clinica_medica',
  clinica: 'clinica_medica',
  cm: 'clinica_medica',
  cirurgia_geral: 'cirurgia_geral',
  'cirurgia geral': 'cirurgia_geral',
  cirurgia: 'cirurgia_geral',
  cg: 'cirurgia_geral',
  ginecologia_obstetricia: 'ginecologia_obstetricia',
  'ginecologia e obstetricia': 'ginecologia_obstetricia',
  ginecologia: 'ginecologia_obstetricia',
  obstetricia: 'ginecologia_obstetricia',
  go: 'ginecologia_obstetricia',
  'g.o': 'ginecologia_obstetricia',
  'g.o.': 'ginecologia_obstetricia',
  pediatria: 'pediatria',
  ped: 'pediatria',
  preventiva: 'preventiva',
  'medicina preventiva': 'preventiva',
  'medicina preventiva e social': 'preventiva',
  'saude coletiva': 'preventiva',
  sus: 'preventiva',
  prev: 'preventiva',
};

function normalizeHeaderKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function resolveSpecialtyAlias(raw: unknown, fallback: SpecialtyId): SpecialtyId {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
  if (VALID_SPECIALTY_IDS.has(cleaned as SpecialtyId)) {
    return cleaned as SpecialtyId;
  }
  return SPECIALTY_ALIASES[cleaned] ?? fallback;
}

function resolveDifficultyAlias(raw: unknown, fallback: DifficultyLevel): DifficultyLevel {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (cleaned === 'baixa' || cleaned === 'facil' || cleaned === 'easy' || cleaned === 'b' || cleaned === 'f') {
    return 'baixa';
  }
  if (cleaned === 'media' || cleaned === 'medio' || cleaned === 'medium' || cleaned === 'm') {
    return 'media';
  }
  if (cleaned === 'alta' || cleaned === 'dificil' || cleaned === 'hard' || cleaned === 'a' || cleaned === 'd') {
    return 'alta';
  }
  return fallback;
}

function clampString(value: string, maxLen: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return `${trimmed.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

function parseCorrectIndexValue(raw: unknown, optionCount: number): number {
  if (typeof raw === 'number' && Number.isInteger(raw)) {
    if (raw >= 0 && raw < optionCount) return raw;
    if (raw >= 1 && raw <= optionCount) return raw - 1;
  }
  const str = String(raw ?? '').trim().toUpperCase();
  const letterMatch = str.match(/^([A-E])(?:[\s).:-]|$)/);
  if (letterMatch) {
    const idx = letterMatch[1].charCodeAt(0) - 65;
    if (idx >= 0 && idx < optionCount) return idx;
  }
  const num = Number(str);
  if (Number.isInteger(num)) {
    if (num >= 0 && num < optionCount) return num;
    if (num >= 1 && num <= optionCount) return num - 1;
  }
  return 0;
}

function defaultOptionComment(isCorrect: boolean, letter: string, takeaway: string): string {
  if (isCorrect) {
    return takeaway
      ? clampString(`Alternativa ${letter} correta. ${takeaway}`, FIELD_LIMITS.questionCommentMax)
      : `Alternativa ${letter} é o gabarito oficial desta questão.`;
  }
  return `Alternativa ${letter} incorreta conforme o quadro clínico e diretrizes vigentes.`;
}

// ============================================================================
// 1. CSV & EXCEL SPREADSHEET PARSING (Questions + Flashcards)
// ============================================================================

export function parseCsvRows(rawCsv: string): string[][] {
  const cleaned = rawCsv.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];

  // Auto-detect delimiter (Brazilian Excel exports CSV with ';', Google Sheets with ',')
  const firstLine = cleaned.split(/\r?\n/)[0] ?? '';
  let semicolonCount = 0;
  let commaCount = 0;
  let tabCount = 0;
  let inQuotes = false;
  for (let i = 0; i < firstLine.length; i += 1) {
    const ch = firstLine[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === ';') semicolonCount += 1;
      else if (ch === ',') commaCount += 1;
      else if (ch === '\t') tabCount += 1;
    }
  }
  const delimiter =
    tabCount > semicolonCount && tabCount > commaCount
      ? '\t'
      : semicolonCount >= commaCount && semicolonCount > 0
        ? ';'
        : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((v) => v.length > 0)) {
    rows.push(row);
  }

  return rows;
}

export function extractSpreadsheetRowsFromArrayBuffer(buffer: ArrayBuffer): string[][] {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: false,
    defval: '',
  });
  return rawRows
    .map((r) => (Array.isArray(r) ? r.map((cell) => String(cell ?? '').trim()) : []))
    .filter((r) => r.some((cell) => cell.length > 0));
}

function getFieldFromRecord(record: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    const val = record[key];
    if (val !== undefined && val.trim().length > 0) {
      return val.trim();
    }
  }
  return '';
}

export function parseQuestionsFromSpreadsheetRows(
  rows: string[][],
  defaults: RawExamImportDefaults,
): { questions: QuestionDraftInput[]; error: string | null } {
  if (rows.length < 2) {
    return {
      questions: [],
      error: 'A planilha precisa ter uma linha de cabeçalho e pelo menos uma linha de questão.',
    };
  }

  const headers = rows[0].map(normalizeHeaderKey);
  const dataRows = rows.slice(1).filter((r) => r.some((c) => c.trim().length > 0));
  if (dataRows.length === 0) {
    return { questions: [], error: 'Nenhuma questão encontrada abaixo do cabeçalho.' };
  }
  if (dataRows.length > 50) {
    return { questions: [], error: 'Importe no máximo 50 questões por lote.' };
  }

  const questions: QuestionDraftInput[] = [];
  const letters = ['A', 'B', 'C', 'D', 'E'] as const;

  for (let idx = 0; idx < dataRows.length; idx += 1) {
    const row = dataRows[idx];
    const rec: Record<string, string> = {};
    headers.forEach((h, colIdx) => {
      if (h) rec[h] = (row[colIdx] ?? '').trim();
    });

    const vignette = clampString(
      getFieldFromRecord(rec, ['enunciado', 'vignette', 'questao', 'pergunta', 'caso_clinico']),
      FIELD_LIMITS.questionVignetteMax,
    );
    const optA = getFieldFromRecord(rec, ['a', 'alt_a', 'alternativa_a', 'opcao_a', 'option_a']);
    const optB = getFieldFromRecord(rec, ['b', 'alt_b', 'alternativa_b', 'opcao_b', 'option_b']);
    const optC = getFieldFromRecord(rec, ['c', 'alt_c', 'alternativa_c', 'opcao_c', 'option_c']);
    const optD = getFieldFromRecord(rec, ['d', 'alt_d', 'alternativa_d', 'opcao_d', 'option_d']);
    const optE = getFieldFromRecord(rec, ['e', 'alt_e', 'alternativa_e', 'opcao_e', 'option_e']);

    const rawOptions = [optA, optB, optC, optD];
    if (optE) rawOptions.push(optE);

    if (rawOptions.some((o) => !o)) {
      return {
        questions: [],
        error: `Linha ${idx + 2}: preencha o enunciado e pelo menos as alternativas A, B, C e D.`,
      };
    }

    const options = rawOptions.map((o) => clampString(o, FIELD_LIMITS.questionOptionMax));
    const rawGabarito = getFieldFromRecord(rec, [
      'gabarito',
      'correta',
      'resposta',
      'correct',
      'correctindex',
      'correct_index',
    ]);
    const correctIndex = parseCorrectIndexValue(rawGabarito, options.length);
    const keyTakeaway = clampString(
      getFieldFromRecord(rec, ['ponto_chave', 'takeaway', 'keytakeaway', 'key_takeaway', 'resumo', 'comentario_geral']),
      FIELD_LIMITS.questionTakeawayMax,
    );

    const generalComment = getFieldFromRecord(rec, ['comentario', 'explicacao', 'justificativa']);
    const optionComments = options.map((_, i) => {
      const l = letters[i].toLowerCase();
      const specific = getFieldFromRecord(rec, [
        `comentario_${l}`,
        `com_${l}`,
        `comment_${l}`,
        `justificativa_${l}`,
      ]);
      if (specific.length >= FIELD_LIMITS.questionCommentMin) {
        return clampString(specific, FIELD_LIMITS.questionCommentMax);
      }
      if (i === correctIndex && generalComment.length >= FIELD_LIMITS.questionCommentMin) {
        return clampString(generalComment, FIELD_LIMITS.questionCommentMax);
      }
      return defaultOptionComment(i === correctIndex, letters[i], keyTakeaway);
    });

    const rawYear = Number(getFieldFromRecord(rec, ['ano', 'year']));
    const year =
      Number.isInteger(rawYear) &&
      rawYear >= FIELD_LIMITS.questionYearMin &&
      rawYear <= FIELD_LIMITS.questionYearMax
        ? rawYear
        : defaults.year;

    const draft: QuestionDraftInput = {
      institution: clampString(
        getFieldFromRecord(rec, ['banca', 'instituicao', 'institution', 'prova']) || defaults.institution || 'ENARE',
        FIELD_LIMITS.questionInstitutionMax,
      ),
      year,
      specialty: resolveSpecialtyAlias(
        getFieldFromRecord(rec, ['especialidade', 'area', 'grande_area', 'specialty']),
        defaults.specialty,
      ),
      subarea: clampString(
        getFieldFromRecord(rec, ['subarea', 'sub_area', 'disciplina']) || defaults.subarea || 'Geral',
        FIELD_LIMITS.questionSubareaMax,
      ),
      subtopic: clampString(
        getFieldFromRecord(rec, ['tema', 'subtema', 'subtopic', 'assunto', 'aula']) ||
          defaults.subtopic ||
          'Revisão Geral',
        FIELD_LIMITS.questionSubtopicMax,
      ),
      difficulty: resolveDifficultyAlias(
        getFieldFromRecord(rec, ['dificuldade', 'nivel', 'difficulty']),
        defaults.difficulty,
      ),
      vignette,
      options,
      optionComments,
      correctIndex,
      keyTakeaway,
    };

    const validationErr = validateQuestionInput(draft);
    if (validationErr) {
      return { questions: [], error: `Linha ${idx + 2}: ${validationErr}` };
    }
    questions.push(draft);
  }

  return { questions, error: null };
}

// ============================================================================
// 2. RAW EXAM TEXT PARSER (Paste exam vignette + A/B/C/D/E + Gabarito)
// ============================================================================

export function parseRawExamQuestionsText(
  rawText: string,
  defaults: RawExamImportDefaults,
): { questions: QuestionDraftInput[]; error: string | null } {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { questions: [], error: 'Cole o texto de pelo menos uma questão antes de importar.' };
  }

  // Extract optional trailing multi-question answer key (e.g. "Gabarito: 1-B, 2-C, 3-A" or "Gabarito:\n1. B\n2. C")
  const footerAnswerKey: Record<number, string> = {};
  let bodyText = normalized;
  const footerMatch = normalized.match(
    /(?:^|\n)\s*gabarito(?:\s+oficial|\s+final)?\s*[:\-]?\s*([\s\S]+)$/i,
  );
  if (footerMatch) {
    const tail = footerMatch[1].trim();
    const pairs = Array.from(tail.matchAll(/(?:^|[\s,;|/])(\d{1,3})\s*[-–.):=]\s*([A-Ea-e])(?=$|[\s,;|/])/g));
    if (pairs.length >= 2) {
      for (const m of pairs) {
        footerAnswerKey[Number(m[1])] = m[2].toUpperCase();
      }
      bodyText = normalized.slice(0, footerMatch.index).trim();
    }
  }

  // Split into question blocks using explicit separators (---, ===) or numbered headers ("Questão 2", "2.", "2)")
  const lines = bodyText.split('\n');
  const blocks: string[] = [];
  let currentLines: string[] = [];
  let sawOptionInCurrent = false;

  const isOptionLine = (line: string) => /^\s*(?:\(?[A-Ea-e]\)|[A-Ea-e][.)\-:])\s+\S/.test(line);
  const isSeparatorLine = (line: string) => /^\s*(?:---+|\*{3,}|===+)\s*$/.test(line);
  const isNewQuestionHeader = (line: string) =>
    /^\s*(?:quest[aã]o\s+\d+\s*[.):\-–]?|q\s*\.?\s*\d+\s*[.):\-–]?|\d{1,3}\s*[.)\-–])\s+/i.test(line);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (isSeparatorLine(trimmed)) {
      if (currentLines.some((l) => l.trim().length > 0)) {
        blocks.push(currentLines.join('\n').trim());
        currentLines = [];
        sawOptionInCurrent = false;
      }
      continue;
    }

    if (sawOptionInCurrent && isNewQuestionHeader(trimmed)) {
      blocks.push(currentLines.join('\n').trim());
      currentLines = [rawLine];
      sawOptionInCurrent = false;
      continue;
    }

    if (isOptionLine(trimmed)) {
      sawOptionInCurrent = true;
    }
    currentLines.push(rawLine);
  }

  if (currentLines.some((l) => l.trim().length > 0)) {
    blocks.push(currentLines.join('\n').trim());
  }

  if (blocks.length === 0) {
    return { questions: [], error: 'Não foi possível identificar nenhuma questão no texto colado.' };
  }
  if (blocks.length > 50) {
    return { questions: [], error: 'Importe no máximo 50 questões por lote.' };
  }

  const questions: QuestionDraftInput[] = [];
  const letters = ['A', 'B', 'C', 'D', 'E'] as const;

  for (let bIdx = 0; bIdx < blocks.length; bIdx += 1) {
    const blockLines = blocks[bIdx].split('\n').map((l) => l.trim()).filter(Boolean);
    const vignetteLines: string[] = [];
    const optionsMap: Partial<Record<string, string>> = {};
    let currentOptKey: string | null = null;
    let gabaritoRaw = '';
    let commentRaw = '';
    let takeawayRaw = '';
    let institution = defaults.institution.trim() || 'ENARE';
    let year = defaults.year;
    let subarea = defaults.subarea.trim() || 'Geral';
    let subtopic = defaults.subtopic.trim() || 'Revisão Geral';

    for (const line of blockLines) {
      const gabMatch = line.match(/^(?:gabarito|resposta(?:\s+correta)?|correta|alt(?:ernativa)?\s+correta)\s*[:=-]\s*(.+)$/i);
      if (gabMatch) {
        gabaritoRaw = gabMatch[1].trim();
        currentOptKey = null;
        continue;
      }

      const comMatch = line.match(/^(?:coment[aá]rio|justificativa|explica[cç][aã]o)\s*[:=-]\s*(.+)$/i);
      if (comMatch) {
        commentRaw = comMatch[1].trim();
        currentOptKey = null;
        continue;
      }

      const takeMatch = line.match(/^(?:ponto[- ]chave|resumo|p[eé]rola)\s*[:=-]\s*(.+)$/i);
      if (takeMatch) {
        takeawayRaw = takeMatch[1].trim();
        currentOptKey = null;
        continue;
      }

      const metaMatch = line.match(/^(?:banca|institui[cç][aã]o)\s*[:=-]\s*(.+)$/i);
      if (metaMatch) {
        const val = metaMatch[1].trim();
        const yrInMeta = val.match(/(20\d{2}|199\d)/);
        if (yrInMeta) {
          const parsedYr = Number(yrInMeta[1]);
          if (parsedYr >= FIELD_LIMITS.questionYearMin && parsedYr <= FIELD_LIMITS.questionYearMax) {
            year = parsedYr;
          }
          const cleanInst = val.replace(yrInMeta[1], '').replace(/[-–/()]/g, ' ').trim();
          if (cleanInst.length >= 2) institution = cleanInst;
        } else if (val.length >= 2) {
          institution = val;
        }
        currentOptKey = null;
        continue;
      }

      const topicMatch = line.match(/^(?:tema|assunto)\s*[:=-]\s*(.+)$/i);
      if (topicMatch) {
        subtopic = topicMatch[1].trim();
        currentOptKey = null;
        continue;
      }

      const subMatch = line.match(/^(?:sub[aá]rea)\s*[:=-]\s*(.+)$/i);
      if (subMatch) {
        subarea = subMatch[1].trim();
        currentOptKey = null;
        continue;
      }

      const optMatch = line.match(/^(?:\(?([A-Ea-e])\)|([A-Ea-e])[.)\-:])\s+(.+)$/);
      if (optMatch) {
        const letter = (optMatch[1] || optMatch[2]).toUpperCase();
        optionsMap[letter] = optMatch[3].trim();
        currentOptKey = letter;
        continue;
      }

      if (currentOptKey && optionsMap[currentOptKey]) {
        optionsMap[currentOptKey] = `${optionsMap[currentOptKey]} ${line}`;
      } else {
        // Strip leading "Questão 1 -" / "1)" prefix on first vignette line
        let cleanLine = line;
        if (vignetteLines.length === 0) {
          const headerPrefix = cleanLine.match(
            /^(?:quest[aã]o\s+(\d+)|q\s*\.?\s*(\d+)|(\d{1,3}))\s*[.):\-–]\s*(.+)$/i,
          );
          if (headerPrefix) {
            const parsedNum = Number(headerPrefix[1] || headerPrefix[2] || headerPrefix[3]);
            if (Number.isInteger(parsedNum) && parsedNum > 0 && !gabaritoRaw && footerAnswerKey[parsedNum]) {
              gabaritoRaw = footerAnswerKey[parsedNum];
            }
            cleanLine = headerPrefix[4].trim();
          }
          // Extract inline "(ENARE 2025)" or "USP-SP 2024 -" prefix if present
          const inlineBanca = cleanLine.match(/^\(?([A-ZÀ-Ú][A-Za-zÀ-ú0-9\s\-/]{1,22}?)\s*[–\-/]?\s*(20\d{2})\)?\s*[:\-–]?\s+(.+)$/);
          if (inlineBanca && !defaults.institution.trim()) {
            const candidateInst = inlineBanca[1].trim();
            const candidateYr = Number(inlineBanca[2]);
            if (candidateInst.length >= 2 && candidateInst.length <= 24) {
              institution = candidateInst;
              year = candidateYr;
              cleanLine = inlineBanca[3].trim();
            }
          }
        }
        vignetteLines.push(cleanLine);
      }
    }

    if (!gabaritoRaw && footerAnswerKey[bIdx + 1]) {
      gabaritoRaw = footerAnswerKey[bIdx + 1];
    }

    const orderedOptions: string[] = [];
    for (const l of ['A', 'B', 'C', 'D'] as const) {
      if (!optionsMap[l]) {
        return {
          questions: [],
          error: `Questão #${bIdx + 1}: não encontramos a alternativa ${l}). Use o formato "A) texto", "B) texto", "C) texto", "D) texto".`,
        };
      }
      orderedOptions.push(clampString(optionsMap[l]!, FIELD_LIMITS.questionOptionMax));
    }
    if (optionsMap.E) {
      orderedOptions.push(clampString(optionsMap.E, FIELD_LIMITS.questionOptionMax));
    }

    const vignette = clampString(vignetteLines.join('\n'), FIELD_LIMITS.questionVignetteMax);
    const correctIndex = parseCorrectIndexValue(gabaritoRaw, orderedOptions.length);
    const keyTakeaway = clampString(takeawayRaw, FIELD_LIMITS.questionTakeawayMax);
    const optionComments = orderedOptions.map((_, idx) => {
      if (idx === correctIndex && commentRaw.length >= FIELD_LIMITS.questionCommentMin) {
        return clampString(commentRaw, FIELD_LIMITS.questionCommentMax);
      }
      return defaultOptionComment(idx === correctIndex, letters[idx], keyTakeaway);
    });

    const draft: QuestionDraftInput = {
      institution: clampString(institution, FIELD_LIMITS.questionInstitutionMax),
      year,
      specialty: defaults.specialty,
      subarea: clampString(subarea, FIELD_LIMITS.questionSubareaMax),
      subtopic: clampString(subtopic, FIELD_LIMITS.questionSubtopicMax),
      difficulty: defaults.difficulty,
      vignette,
      options: orderedOptions,
      optionComments,
      correctIndex,
      keyTakeaway,
    };

    const err = validateQuestionInput(draft);
    if (err) {
      return { questions: [], error: `Questão #${bIdx + 1}: ${err}` };
    }
    questions.push(draft);
  }

  return { questions, error: null };
}

// ============================================================================
// 3. BULK FLASHCARD PARSERS (Quick Text + CSV / Excel + JSON)
// ============================================================================

export function parseRawFlashcardsText(
  rawText: string,
  defaults: FlashcardImportDefaults,
): { flashcards: FlashcardDraftInput[]; error: string | null } {
  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) {
    return { flashcards: [], error: 'Cole pelo menos um flashcard antes de importar.' };
  }

  const drafts: FlashcardDraftInput[] = [];
  const defaultSubarea = clampString(defaults.subarea || 'Geral', FIELD_LIMITS.flashcardSubareaMax);
  const defaultTopic = clampString(defaults.topic || 'Revisão Geral', FIELD_LIMITS.flashcardTopicMax);

  // Detect Q:/A: or P:/R: block style vs single-line delimited style ("Frente ; Verso" or "Frente | Verso" or "Frente \t Verso")
  const hasPrBlocks = /(?:^|\n)\s*(?:p|frente|q|pergunta)\s*[:=-]\s*/i.test(cleaned);

  if (hasPrBlocks) {
    const blocks = cleaned
      .split(/\n(?=\s*(?:p|frente|q|pergunta)\s*[:=-])/i)
      .map((b) => b.trim())
      .filter(Boolean);

    for (let i = 0; i < blocks.length; i += 1) {
      const match = blocks[i].match(
        /^\s*(?:p|frente|q|pergunta)\s*[:=-]\s*([\s\S]+?)\n\s*(?:r|verso|a|resposta)\s*[:=-]\s*([\s\S]+)$/i,
      );
      if (!match) {
        return {
          flashcards: [],
          error: `Bloco #${i + 1}: use o formato "P: pergunta" em uma linha e "R: resposta" na linha seguinte.`,
        };
      }
      const front = clampString(match[1], FIELD_LIMITS.flashcardFrontMax);
      const back = clampString(match[2], FIELD_LIMITS.flashcardBackMax);
      const err = validateFlashcardInput({
        front,
        back,
        subarea: defaultSubarea,
        topic: defaultTopic,
      });
      if (err) return { flashcards: [], error: `Flashcard #${i + 1}: ${err}` };
      drafts.push({
        front,
        back,
        specialty: defaults.specialty,
        subarea: defaultSubarea,
        topic: defaultTopic,
      });
    }
  } else {
    const lines = cleaned
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !/^---+$/g.test(l));

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const parts = line.includes('\t')
        ? line.split('\t')
        : line.includes(';')
          ? line.split(';')
          : line.includes('|')
            ? line.split('|')
            : line.split('::');

      if (parts.length < 2) {
        return {
          flashcards: [],
          error: `Linha ${i + 1}: separe Frente e Verso usando ";", "|" ou TAB (ex.: Pergunta ; Resposta).`,
        };
      }

      const front = clampString(parts[0], FIELD_LIMITS.flashcardFrontMax);
      const back = clampString(parts[1], FIELD_LIMITS.flashcardBackMax);
      const subarea = clampString(parts[2] || defaultSubarea, FIELD_LIMITS.flashcardSubareaMax);
      const topic = clampString(parts[3] || defaultTopic, FIELD_LIMITS.flashcardTopicMax);
      const err = validateFlashcardInput({ front, back, subarea, topic });
      if (err) return { flashcards: [], error: `Linha ${i + 1}: ${err}` };
      drafts.push({
        front,
        back,
        specialty: defaults.specialty,
        subarea,
        topic,
      });
    }
  }

  if (drafts.length === 0) {
    return { flashcards: [], error: 'Nenhum flashcard válido encontrado.' };
  }
  if (drafts.length > 100) {
    return { flashcards: [], error: 'Importe no máximo 100 flashcards por lote.' };
  }

  return { flashcards: drafts, error: null };
}

export function parseFlashcardsFromSpreadsheetRows(
  rows: string[][],
  defaults: FlashcardImportDefaults,
): { flashcards: FlashcardDraftInput[]; error: string | null } {
  if (rows.length === 0) {
    return { flashcards: [], error: 'Planilha vazia.' };
  }

  const firstRowNormalized = rows[0].map(normalizeHeaderKey);
  const hasHeader = firstRowNormalized.some((h) =>
    ['frente', 'front', 'pergunta', 'verso', 'back', 'resposta'].includes(h),
  );
  const headers = hasHeader
    ? firstRowNormalized
    : ['frente', 'verso', 'especialidade', 'subarea', 'tema'];
  const dataRows = (hasHeader ? rows.slice(1) : rows).filter((r) =>
    r.some((c) => c.trim().length > 0),
  );

  if (dataRows.length === 0) {
    return { flashcards: [], error: 'Nenhuma linha de flashcard encontrada na planilha.' };
  }
  if (dataRows.length > 100) {
    return { flashcards: [], error: 'Importe no máximo 100 flashcards por lote.' };
  }

  const flashcards: FlashcardDraftInput[] = [];
  for (let i = 0; i < dataRows.length; i += 1) {
    const row = dataRows[i];
    const rec: Record<string, string> = {};
    headers.forEach((h, colIdx) => {
      if (h) rec[h] = (row[colIdx] ?? '').trim();
    });

    const front = clampString(
      getFieldFromRecord(rec, ['frente', 'front', 'pergunta', 'question']) || row[0] || '',
      FIELD_LIMITS.flashcardFrontMax,
    );
    const back = clampString(
      getFieldFromRecord(rec, ['verso', 'back', 'resposta', 'answer']) || row[1] || '',
      FIELD_LIMITS.flashcardBackMax,
    );
    const specialty = resolveSpecialtyAlias(
      getFieldFromRecord(rec, ['especialidade', 'area', 'grande_area', 'specialty']),
      defaults.specialty,
    );
    const subarea = clampString(
      getFieldFromRecord(rec, ['subarea', 'sub_area']) || defaults.subarea || 'Geral',
      FIELD_LIMITS.flashcardSubareaMax,
    );
    const topic = clampString(
      getFieldFromRecord(rec, ['tema', 'subtema', 'topic', 'assunto', 'aula']) ||
        defaults.topic ||
        'Revisão Geral',
      FIELD_LIMITS.flashcardTopicMax,
    );

    const err = validateFlashcardInput({ front, back, subarea, topic });
    if (err) {
      return { flashcards: [], error: `Linha ${hasHeader ? i + 2 : i + 1}: ${err}` };
    }
    flashcards.push({ front, back, specialty, subarea, topic });
  }

  return { flashcards, error: null };
}

export function parseImportedFlashcardsJson(
  rawJson: string,
  defaults: FlashcardImportDefaults,
): { flashcards: FlashcardDraftInput[]; error: string | null } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { flashcards: [], error: 'JSON inválido. Verifique as aspas e colchetes.' };
  }

  const items = Array.isArray(parsed) ? parsed : [parsed];
  if (items.length === 0) {
    return { flashcards: [], error: 'O JSON não contém nenhum flashcard.' };
  }
  if (items.length > 100) {
    return { flashcards: [], error: 'Importe no máximo 100 flashcards por lote.' };
  }

  const flashcards: FlashcardDraftInput[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const raw = items[i] as Record<string, unknown>;
    if (!raw || typeof raw !== 'object') {
      return { flashcards: [], error: `Item #${i + 1}: formato inválido.` };
    }
    const front = clampString(String(raw.front ?? raw.frente ?? ''), FIELD_LIMITS.flashcardFrontMax);
    const back = clampString(String(raw.back ?? raw.verso ?? ''), FIELD_LIMITS.flashcardBackMax);
    const specialty = resolveSpecialtyAlias(raw.specialty ?? raw.especialidade, defaults.specialty);
    const subarea = clampString(
      String(raw.subarea ?? defaults.subarea ?? 'Geral'),
      FIELD_LIMITS.flashcardSubareaMax,
    );
    const topic = clampString(
      String(raw.topic ?? raw.tema ?? defaults.topic ?? 'Revisão Geral'),
      FIELD_LIMITS.flashcardTopicMax,
    );
    const err = validateFlashcardInput({ front, back, subarea, topic });
    if (err) return { flashcards: [], error: `Flashcard #${i + 1}: ${err}` };
    flashcards.push({ front, back, specialty, subarea, topic });
  }

  return { flashcards, error: null };
}

export const QUESTION_CSV_TEMPLATE = [
  'banca;ano;especialidade;subarea;tema;dificuldade;enunciado;a;b;c;d;e;gabarito;ponto_chave;comentario',
  '"ENARE";2025;clinica_medica;"Cardiologia";"Síndrome Coronariana Aguda";"media";"Paciente de 62 anos chega com dor torácica típica há 40 min e supra de ST em DII, DIII e aVF. Qual a conduta imediata em hospital com hemodinâmica?";"Trombólise química após 6 horas";"Angioplastia primária em até 90 minutos";"Alta com AAS e retorno ambulatorial";"Teste ergométrico de urgência";"";"B";"IAMCSST em centro com hemodinâmica -> ICP primária em até 90 min";"Com serviço de hemodinâmica disponível, a angioplastia primária em até 90 min é padrão-ouro."',
].join('\n');

export const FLASHCARD_CSV_TEMPLATE = [
  'frente;verso;especialidade;subarea;tema',
  '"Qual o tempo porta-balão ideal no IAMCSST?";"Até 90 minutos em hospital com hemodinâmica disponível.";clinica_medica;"Cardiologia";"Síndrome Coronariana Aguda"',
  '"Qual a droga de escolha na crise convulsiva da eclâmpsia?";"Sulfato de magnésio (esquema de Pritchard ou Zuspan).";ginecologia_obstetricia;"Obstetrícia";"Pré-eclâmpsia e Eclâmpsia"',
].join('\n');

// ============================================================================
// 4. FULL WORKSPACE BACKUP SERIALIZATION & VALIDATED RESTORE
// ============================================================================

export interface WorkspaceBackupPayload {
  app: 'PH. Residência';
  formatVersion: 1;
  exportedAt: string;
  data: LocalWorkspaceState;
}

export function serializeWorkspaceBackup(workspace: LocalWorkspaceState): string {
  const payload: WorkspaceBackupPayload = {
    app: 'PH. Residência',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    data: workspace,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseWorkspaceBackup(
  rawJson: string,
  fallbackProfile: UserStudyProfile,
): { workspace: LocalWorkspaceState | null; error: string | null } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      workspace: null,
      error: 'Arquivo de backup inválido. Certifique-se de selecionar um arquivo .json exportado pelo PH. Residência.',
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { workspace: null, error: 'Estrutura de backup inválida.' };
  }

  const root = parsed as Record<string, unknown>;
  const data = (root.data && typeof root.data === 'object' ? root.data : root) as Partial<LocalWorkspaceState>;

  const hasAnyCollection =
    Array.isArray(data.questions) ||
    Array.isArray(data.flashcards) ||
    Array.isArray(data.notes) ||
    Array.isArray(data.tasks) ||
    Array.isArray(data.simulados) ||
    Array.isArray(data.studySessions) ||
    (data.attempts && typeof data.attempts === 'object');

  if (!hasAnyCollection) {
    return {
      workspace: null,
      error: 'Este arquivo JSON não contém coleções de dados do PH. Residência.',
    };
  }

  const rawProfile = data.profile as Partial<UserStudyProfile> | undefined;
  const profile: UserStudyProfile = {
    targetSpecialty:
      typeof rawProfile?.targetSpecialty === 'string' && rawProfile.targetSpecialty.trim().length >= 2
        ? clampString(rawProfile.targetSpecialty, 80)
        : fallbackProfile.targetSpecialty,
    targetExam:
      typeof rawProfile?.targetExam === 'string' && rawProfile.targetExam.trim().length >= 2
        ? clampString(rawProfile.targetExam, 60)
        : fallbackProfile.targetExam,
    dailyQuestionGoal:
      typeof rawProfile?.dailyQuestionGoal === 'number' &&
      rawProfile.dailyQuestionGoal >= 5 &&
      rawProfile.dailyQuestionGoal <= 200
        ? Math.round(rawProfile.dailyQuestionGoal)
        : fallbackProfile.dailyQuestionGoal,
    examDate:
      typeof rawProfile?.examDate === 'string' && DATE_PATTERN.test(rawProfile.examDate)
        ? rawProfile.examDate
        : fallbackProfile.examDate,
  };

  const questions: MedicalQuestion[] = Array.isArray(data.questions)
    ? data.questions
        .filter((q): q is MedicalQuestion => Boolean(q && typeof q.id === 'string' && typeof q.vignette === 'string'))
        .map((q) => ({
          ...q,
          specialty: resolveSpecialtyAlias(q.specialty, 'clinica_medica'),
          subarea: resolveQuestionSubarea(q),
        }))
    : [];

  const customTopics: CustomTopicBox[] = Array.isArray(data.customTopics)
    ? data.customTopics.filter(
        (b): b is CustomTopicBox => Boolean(b && typeof b.id === 'string' && typeof b.subarea === 'string'),
      )
    : [];

  const attempts: Record<string, QuestionAttempt> = {};
  if (data.attempts && typeof data.attempts === 'object') {
    for (const [key, item] of Object.entries(data.attempts)) {
      if (!item || typeof item !== 'object') continue;
      attempts[key] = {
        questionId: String(item.questionId ?? key),
        specialty: resolveSpecialtyAlias(item.specialty, 'clinica_medica'),
        selectedIndex: Number(item.selectedIndex ?? -1),
        isCorrect: Boolean(item.isCorrect),
        flagged: Boolean(item.flagged),
        attemptsCount: Math.max(0, Number(item.attemptsCount ?? 0)),
        wrongCount: Math.max(0, Number(item.wrongCount ?? 0)),
        answeredDate:
          typeof item.answeredDate === 'string' && DATE_PATTERN.test(item.answeredDate)
            ? item.answeredDate
            : getLocalDateString(),
      };
    }
  }

  const flashcards: Flashcard[] = Array.isArray(data.flashcards)
    ? data.flashcards
        .filter((c): c is Flashcard => Boolean(c && typeof c.id === 'string' && typeof c.front === 'string'))
        .map((c) => ({
          ...c,
          specialty: resolveSpecialtyAlias(c.specialty, 'clinica_medica'),
          subarea: resolveFlashcardSubarea(c),
        }))
    : [];

  const simulados: SimuladoResult[] = Array.isArray(data.simulados)
    ? data.simulados.filter((s): s is SimuladoResult => Boolean(s && typeof s.id === 'string'))
    : [];

  const notes: ClinicalNote[] = Array.isArray(data.notes)
    ? data.notes.filter((n): n is ClinicalNote => Boolean(n && typeof n.id === 'string' && typeof n.title === 'string'))
    : [];

  const tasks: StudyTask[] = Array.isArray(data.tasks)
    ? data.tasks
        .filter((t): t is StudyTask => Boolean(t && typeof t.id === 'string' && typeof t.title === 'string'))
        .map((t) => ({
          ...t,
          scheduledDate: resolveTaskScheduledDate(t),
        }))
    : [];

  const studySessions: StudySession[] = Array.isArray(data.studySessions)
    ? data.studySessions.filter(
        (s): s is StudySession =>
          Boolean(
            s &&
              typeof s.id === 'string' &&
              VALID_SPECIALTY_IDS.has(s.specialty) &&
              typeof s.durationSeconds === 'number' &&
              s.durationSeconds >= 60 &&
              DATE_PATTERN.test(s.studyDate),
          ),
      )
    : [];

  const questionActivityDates = Array.isArray(data.questionActivityDates)
    ? Array.from(
        new Set(
          data.questionActivityDates.filter(
            (d): d is string => typeof d === 'string' && DATE_PATTERN.test(d),
          ),
        ),
      ).sort()
    : [];

  const activityLog: StudyActivityEntry[] = Array.isArray(data.activityLog)
    ? data.activityLog.filter(
        (e): e is StudyActivityEntry =>
          Boolean(e && typeof e.id === 'string' && DATE_PATTERN.test(e.date)),
      )
    : [];

  return {
    workspace: {
      profile,
      questions,
      customTopics,
      attempts,
      questionActivityDates,
      activityLog,
      flashcards,
      simulados,
      notes,
      tasks,
      studySessions,
      demoContentCleared: true,
    },
    error: null,
  };
}

export function mergeWorkspaces(
  current: LocalWorkspaceState,
  incoming: LocalWorkspaceState,
): LocalWorkspaceState {
  const mergeById = <T extends { id: string }>(base: T[], added: T[]): T[] => {
    const map = new Map<string, T>();
    for (const item of base) map.set(item.id, item);
    for (const item of added) map.set(item.id, item);
    return Array.from(map.values());
  };

  return {
    profile: incoming.profile ?? current.profile,
    questions: mergeById(current.questions, incoming.questions),
    customTopics: mergeById(current.customTopics, incoming.customTopics),
    attempts: { ...current.attempts, ...incoming.attempts },
    questionActivityDates: Array.from(
      new Set([...current.questionActivityDates, ...incoming.questionActivityDates]),
    ).sort(),
    activityLog: mergeById(current.activityLog, incoming.activityLog),
    flashcards: mergeById(current.flashcards, incoming.flashcards),
    simulados: mergeById(current.simulados, incoming.simulados),
    notes: mergeById(current.notes, incoming.notes),
    tasks: mergeById(current.tasks, incoming.tasks),
    studySessions: mergeById(current.studySessions, incoming.studySessions),
    demoContentCleared: true,
  };
}

// ============================================================================
// 5. XSS-SAFE PRINT / PDF EXPORT (Caderno Clínico & Caderno de Erros)
// ============================================================================

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPrintDocumentShell(title: string, subtitle: string, bodyHtml: string): string {
  const safeTitle = escapeHtml(title);
  const safeSubtitle = escapeHtml(subtitle);
  const generatedAt = new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${safeTitle} — PH. Residência</title>
  <style>
    @page { margin: 16mm; size: A4; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #18181b;
      background: #ffffff;
      margin: 0;
      padding: 0;
      line-height: 1.5;
      font-size: 12px;
    }
    .doc-header {
      border-bottom: 2px solid #dc2626;
      padding-bottom: 12px;
      margin-bottom: 20px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
    }
    .brand {
      font-size: 18px;
      font-weight: 800;
      color: #09090b;
      letter-spacing: -0.02em;
    }
    .brand span { color: #dc2626; }
    .doc-title {
      font-size: 15px;
      font-weight: 700;
      margin-top: 4px;
      color: #18181b;
    }
    .doc-meta {
      font-size: 11px;
      color: #52525b;
      text-align: right;
    }
    .card {
      border: 1px solid #e4e4e7;
      border-left: 4px solid #dc2626;
      border-radius: 6px;
      padding: 12px 14px;
      margin-bottom: 14px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .card-meta {
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #71717a;
      margin-bottom: 4px;
    }
    .card-title {
      font-size: 14px;
      font-weight: 700;
      color: #09090b;
      margin: 0 0 8px 0;
    }
    .card-body {
      white-space: pre-wrap;
      color: #27272a;
      margin: 0;
    }
    .pearl {
      margin-top: 10px;
      padding: 8px 10px;
      background: #fef2f2;
      border: 1px solid #fecaca;
      border-radius: 4px;
      font-size: 11.5px;
      color: #7f1d1d;
    }
    .options {
      list-style: none;
      padding: 0;
      margin: 10px 0 0 0;
    }
    .options li {
      padding: 5px 8px;
      margin-bottom: 4px;
      border-radius: 4px;
      border: 1px solid #e4e4e7;
      font-size: 11.5px;
    }
    .options li.correct {
      background: #ecfdf5;
      border-color: #6ee7b7;
      color: #065f46;
      font-weight: 600;
    }
    .options li.wrong {
      background: #fef2f2;
      border-color: #fca5a5;
      color: #991b1b;
    }
    .comment {
      margin-top: 8px;
      font-size: 11px;
      color: #3f3f46;
      background: #f4f4f5;
      padding: 8px 10px;
      border-radius: 4px;
    }
    .empty {
      padding: 24px;
      text-align: center;
      color: #71717a;
      border: 1px dashed #d4d4d8;
      border-radius: 6px;
    }
  </style>
</head>
<body>
  <header class="doc-header">
    <div>
      <div class="brand"><span>PH.</span> Residência</div>
      <div class="doc-title">${safeTitle}</div>
    </div>
    <div class="doc-meta">
      <div>${safeSubtitle}</div>
      <div>Gerado em ${escapeHtml(generatedAt)}</div>
    </div>
  </header>
  ${bodyHtml}
</body>
</html>`;
}

export function buildClinicalNotebookPrintHtml(notes: ClinicalNote[]): string {
  const bodyHtml =
    notes.length === 0
      ? '<div class="empty">Nenhuma anotação cadastrada no Caderno Clínico.</div>'
      : notes
          .map((note) => {
            const area = SPECIALTY_MAP[note.specialty]?.label ?? note.specialty;
            const pearlHtml = note.highYieldPearl
              ? `<div class="pearl"><strong>Ponto de Prova:</strong> ${escapeHtml(note.highYieldPearl)}</div>`
              : '';
            return `<article class="card">
              <div class="card-meta">${escapeHtml(area)} · ${escapeHtml(note.topic)} · ${escapeHtml(note.updatedDate)}</div>
              <h2 class="card-title">${escapeHtml(note.title)}</h2>
              <p class="card-body">${escapeHtml(note.content)}</p>
              ${pearlHtml}
            </article>`;
          })
          .join('\n');

  return buildPrintDocumentShell(
    'Caderno Clínico — Resumos de Alta Rentabilidade',
    `${notes.length} ${notes.length === 1 ? 'anotação' : 'anotações'}`,
    bodyHtml,
  );
}

export function buildErrorNotebookPrintHtml(
  questions: MedicalQuestion[],
  attempts: Record<string, QuestionAttempt>,
): string {
  const pendingErrors = questions.filter((q) => isQuestionPendingError(attempts[q.id]));
  const letters = ['A', 'B', 'C', 'D', 'E'] as const;

  const bodyHtml =
    pendingErrors.length === 0
      ? '<div class="empty">Nenhum erro pendente no Caderno de Erros no momento.</div>'
      : pendingErrors
          .map((q, index) => {
            const area = SPECIALTY_MAP[q.specialty]?.label ?? q.specialty;
            const subarea = resolveQuestionSubarea(q);
            const topic = resolveQuestionLessonTopic(q);
            const attempt = attempts[q.id];
            const optionsHtml = q.options
              .map((opt, idx) => {
                const isCorrect = idx === q.correctIndex;
                const isMarkedWrong = attempt && attempt.selectedIndex === idx && !isCorrect;
                const cls = isCorrect ? 'correct' : isMarkedWrong ? 'wrong' : '';
                const badge = isCorrect ? ' (Gabarito)' : isMarkedWrong ? ' (Sua resposta)' : '';
                return `<li class="${cls}"><strong>${letters[idx]})</strong> ${escapeHtml(opt)}${badge}</li>`;
              })
              .join('');
            const correctComment = q.optionComments[q.correctIndex] ?? '';
            const takeawayHtml = q.keyTakeaway
              ? `<div class="pearl"><strong>Ponto-Chave:</strong> ${escapeHtml(q.keyTakeaway)}</div>`
              : '';
            const commentHtml = correctComment
              ? `<div class="comment"><strong>Comentário do Gabarito (${letters[q.correctIndex]}):</strong> ${escapeHtml(correctComment)}</div>`
              : '';

            return `<article class="card">
              <div class="card-meta">#${index + 1} · ${escapeHtml(q.institution)} ${q.year} · ${escapeHtml(area)} · ${escapeHtml(subarea)} · ${escapeHtml(topic)}</div>
              <p class="card-body">${escapeHtml(q.vignette)}</p>
              <ul class="options">${optionsHtml}</ul>
              ${commentHtml}
              ${takeawayHtml}
            </article>`;
          })
          .join('\n');

  return buildPrintDocumentShell(
    'Caderno de Erros — Revisão Ativa',
    `${pendingErrors.length} ${pendingErrors.length === 1 ? 'questão pendente' : 'questões pendentes'}`,
    bodyHtml,
  );
}

/**
 * Triggers the browser's native Print / Save as PDF dialog using a hidden iframe
 * (never uses window.open, so it works reliably inside sandboxed iframes and PWAs).
 */
export function printHtmlAsPdf(html: string): boolean {
  if (typeof document === 'undefined') return false;
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  if (!win) {
    document.body.removeChild(iframe);
    return false;
  }

  win.document.open();
  win.document.write(html);
  win.document.close();

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 1500);
  };

  setTimeout(() => {
    try {
      win.focus();
      win.print();
    } finally {
      cleanup();
    }
  }, 120);

  return true;
}

export function triggerTextFileDownload(
  content: string,
  filename: string,
  mimeType: string = 'application/json;charset=utf-8',
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function summarizeBackupStats(workspace: LocalWorkspaceState): {
  questions: number;
  errors: number;
  flashcards: number;
  notes: number;
  tasks: number;
  simulados: number;
  studyTimeLabel: string;
} {
  const errors = workspace.questions.filter((q) =>
    isQuestionPendingError(workspace.attempts[q.id]),
  ).length;
  const totalSeconds = (workspace.studySessions ?? []).reduce(
    (sum, s) => sum + Math.max(0, s.durationSeconds),
    0,
  );
  return {
    questions: workspace.questions.length,
    errors,
    flashcards: workspace.flashcards.length,
    notes: workspace.notes.length,
    tasks: workspace.tasks.length,
    simulados: workspace.simulados.length,
    studyTimeLabel: formatStudyDurationPtBr(totalSeconds),
  };
}

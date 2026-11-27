/**
 * AutoMix AI — Client-Side LRC & Synchronized Lyrics Parser
 *
 * Supports:
 * - Standard minute/second timestamps: [mm:ss.xx] or [mm:ss.xxx]
 * - Millisecond (3-digit) or centisecond (2-digit) precision
 * - Multiple timestamps per line: [00:12.50][00:24.00]Repeated Chorus
 * - Metadata tags: [ti:Title], [ar:Artist], [al:Album], [offset:+500]
 * - Inline word-level tags: <mm:ss.xx>word or <mm:ss.xxx>word
 * - Structured JSON/YAML lyricsfile from LRCLIB
 * - Sorting by playback timestamp and resilient error recovery
 */

import type { LyricLine, LyricWord } from '../types';

export interface ParsedLRCResult {
  lines: LyricLine[];
  metadata: Record<string, string>;
  offsetMs: number;
}

// Regex for LRC line timestamps: [mm:ss.xx] or [mm:ss.xxx]
const LRC_TIMESTAMP_REGEX = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
// Regex for metadata tags: [key:value]
const LRC_META_REGEX = /^\[([a-zA-Z]+):([^\]]*)\]$/;
// Regex for inline word timestamps: <mm:ss.xx>word or <mm:ss.xxx>word
const INLINE_WORD_REGEX = /<(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?>([^<]+)/g;

/**
 * Convert [mm:ss.xx] parts into seconds.
 */
export function timeStringToSeconds(
  minutes: string,
  seconds: string,
  fractions?: string
): number {
  const min = parseInt(minutes, 10) || 0;
  const sec = parseInt(seconds, 10) || 0;
  let frac = 0;
  if (fractions) {
    if (fractions.length === 1) {
      frac = parseInt(fractions, 10) / 10;
    } else if (fractions.length === 2) {
      frac = parseInt(fractions, 10) / 100;
    } else {
      frac = parseInt(fractions.slice(0, 3), 10) / 1000;
    }
  }
  return min * 60 + sec + frac;
}

/**
 * Parse inline word-level timestamps in the format:
 * "<00:12.50>Hello <00:13.10>world"
 */
export function parseInlineWords(
  textWithWords: string,
  _lineBaseTime: number,
  offsetSeconds = 0
): { cleanText: string; words: LyricWord[] } {
  const words: LyricWord[] = [];
  let match: RegExpExecArray | null;
  let hasMatches = false;

  INLINE_WORD_REGEX.lastIndex = 0;
  while ((match = INLINE_WORD_REGEX.exec(textWithWords)) !== null) {
    hasMatches = true;
    const [, min, sec, frac, wordText] = match;
    const wordTime = Math.max(0, timeStringToSeconds(min, sec, frac) + offsetSeconds);
    const cleanWord = wordText.trim();
    if (cleanWord) {
      words.push({
        time: Math.round(wordTime * 1000) / 1000,
        text: cleanWord,
      });
    }
  }

  if (hasMatches && words.length > 0) {
    const cleanText = words.map((w) => w.text).join(' ');
    return { cleanText, words };
  }

  // If no word tags, strip any stray tags and return original
  const cleanText = textWithWords.replace(/<[^>]+>/g, '').trim();
  return { cleanText, words: [] };
}

/**
 * Main LRC Parser for raw lyrics strings.
 */
export function parseLRC(rawLrc: string, manualOffsetMs = 0): ParsedLRCResult {
  if (!rawLrc || typeof rawLrc !== 'string') {
    return { lines: [], metadata: {}, offsetMs: manualOffsetMs };
  }

  const lines = rawLrc.split(/\r?\n/);
  const metadata: Record<string, string> = {};
  const parsedLines: LyricLine[] = [];
  let fileOffsetMs = 0;

  // First pass: extract metadata tags including [offset:+/-ms]
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const metaMatch = trimmed.match(LRC_META_REGEX);
    if (metaMatch) {
      const key = metaMatch[1].toLowerCase();
      const val = metaMatch[2].trim();
      metadata[key] = val;
      if (key === 'offset') {
        const parsedOffset = parseInt(val, 10);
        if (!isNaN(parsedOffset)) {
          fileOffsetMs = parsedOffset;
        }
      }
    }
  }

  const totalOffsetSeconds = (fileOffsetMs + manualOffsetMs) / 1000;

  // Second pass: parse lyric lines and timestamps
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Skip metadata lines
    if (LRC_META_REGEX.test(trimmed)) {
      continue;
    }

    // Find all [mm:ss.xx] timestamps in this line
    LRC_TIMESTAMP_REGEX.lastIndex = 0;
    const matches: { min: string; sec: string; frac?: string }[] = [];
    let match: RegExpExecArray | null;

    while ((match = LRC_TIMESTAMP_REGEX.exec(trimmed)) !== null) {
      matches.push({
        min: match[1],
        sec: match[2],
        frac: match[3],
      });
    }

    if (matches.length === 0) {
      // Non-timed line (or plain text)
      continue;
    }

    // Strip timestamps from line to obtain lyric text
    const textPart = trimmed.replace(LRC_TIMESTAMP_REGEX, '').trim();

    // Check for inline word timestamps
    const { cleanText, words } = parseInlineWords(textPart, 0, totalOffsetSeconds);

    // One line may have multiple timestamps (e.g. repeated lines)
    for (const m of matches) {
      const baseSec = timeStringToSeconds(m.min, m.sec, m.frac);
      const adjustedSec = Math.max(0, baseSec + totalOffsetSeconds);

      // If we have inline words, adjust their times relative to line if needed
      let lineWords: LyricWord[] | undefined;
      if (words.length > 0) {
        lineWords = words;
      }

      parsedLines.push({
        time: Math.round(adjustedSec * 1000) / 1000,
        text: cleanText,
        ...(lineWords && lineWords.length > 0 ? { words: lineWords } : {}),
      });
    }
  }

  // Sort by timestamp ascending
  parsedLines.sort((a, b) => a.time - b.time);

  return {
    lines: parsedLines,
    metadata,
    offsetMs: fileOffsetMs + manualOffsetMs,
  };
}

/**
 * Parse LRCLIB's YAML or JSON word-level lyricsfile structure.
 * Example JSON/YAML representation:
 * [
 *   { "time": 12.5, "text": "First line", "words": [{"time": 12.5, "text": "First"}, ...] }
 * ]
 */
export function parseLyricsFile(content: string): LyricLine[] {
  if (!content || typeof content !== 'string') return [];

  // Attempt JSON parse first
  try {
    const parsed = JSON.parse(content);
    if (Array.isArray(parsed)) {
      return parsed
        .filter((item) => item && typeof item.time === 'number')
        .map((item) => ({
          time: Number(item.time),
          text: String(item.text || ''),
          words: Array.isArray(item.words)
            ? item.words.map((w: any) => ({
                time: Number(w.time ?? (w.start_ms ? w.start_ms / 1000 : 0)),
                text: String(w.text || ''),
              }))
            : undefined,
        }))
        .sort((a, b) => a.time - b.time);
    }
  } catch {}

  // Fallback: parse as standard LRC
  return parseLRC(content).lines;
}

/**
 * Format seconds into a friendly mm:ss timestamp for display.
 */
export function formatLrcTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export interface VerifiedQuoteResult {
  verified: boolean;
  exactQuote: string | null;
}

function normalizeChar(ch: string): string {
  switch (ch) {
    case "\u015F":
    case "\u015E":
      return "ș";
    case "\u0163":
    case "\u0162":
      return "ț";
    case "\u201C":
    case "\u201D":
    case "\u201E":
    case "\u00AB":
    case "\u00BB":
      return '"';
    case "\u2018":
    case "\u2019":
    case "\u201A":
      return "'";
    case "\u2013":
    case "\u2014":
    case "\u2212":
      return "-";
    default:
      return ch.normalize("NFKC").toLowerCase();
  }
}

function buildNormalizedMap(rawText: string): {
  normalized: string;
  sourceIndices: number[];
} {
  const chars: string[] = [];
  const sourceIndices: number[] = [];
  let prevWasSpace = true;

  for (let i = 0; i < rawText.length; i++) {
    const ch = rawText[i];
    if (/\s/.test(ch)) {
      if (!prevWasSpace) {
        chars.push(" ");
        sourceIndices.push(i);
        prevWasSpace = true;
      }
      continue;
    }
    prevWasSpace = false;
    const mapped = normalizeChar(ch);
    for (let k = 0; k < mapped.length; k++) {
      chars.push(mapped[k]);
      sourceIndices.push(i);
    }
  }

  if (chars.length > 0 && chars[chars.length - 1] === " ") {
    chars.pop();
    sourceIndices.pop();
  }

  return { normalized: chars.join(""), sourceIndices };
}

/**
 * Verifies that a proposed quote exists verbatim (up to whitespace/punctuation normalization)
 * inside the uploaded competing offer source text.
 */
export function verifyVerbatimQuote(
  rawSource: string,
  candidateQuote: string | null | undefined
): VerifiedQuoteResult {
  if (!rawSource || !candidateQuote) {
    return { verified: false, exactQuote: null };
  }
  const trimmed = candidateQuote.trim();
  if (trimmed.length < 3) {
    return { verified: false, exactQuote: null };
  }

  const directIdx = rawSource.indexOf(trimmed);
  if (directIdx >= 0) {
    return { verified: true, exactQuote: trimmed };
  }

  const haystack = buildNormalizedMap(rawSource);
  const needle = buildNormalizedMap(trimmed);
  if (!needle.normalized || needle.normalized.length < 3) {
    return { verified: false, exactQuote: null };
  }

  const matchIdx = haystack.normalized.indexOf(needle.normalized);
  if (matchIdx < 0) {
    return { verified: false, exactQuote: null };
  }

  const startOffset = haystack.sourceIndices[matchIdx];
  const endOffset = haystack.sourceIndices[matchIdx + needle.normalized.length - 1] + 1;
  return {
    verified: true,
    exactQuote: rawSource.slice(startOffset, endOffset).trim(),
  };
}

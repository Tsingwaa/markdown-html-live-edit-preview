import { isAbsolute, normalize, relative as pathRelative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const target = (uri) =>
  uri?.scheme === "file" &&
  /\.(?:md|markdown|mdown|mkd|mkdn|rmd|qmd|mdx|html?)$/i.test(uri.path);

export function canRedirect({ uri, enabled, dirty, active, text, manual }) {
  return (
    enabled &&
    target(uri) &&
    !/\/\.gemini\/[^/]+\/brain\//.test(uri.path) &&
    !dirty &&
    active &&
    text &&
    !manual
  );
}

export function replace(source, version, ranges, message, eol) {
  const { id, value } = message;
  if (
    message.version !== version ||
    !Number.isSafeInteger(id) ||
    id < 0 ||
    id >= ranges.length ||
    typeof value !== "string"
  )
    return;
  if (!Array.isArray(ranges[id])) return;
  const [start, end] = ranges[id];
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return;
  if (start < 0 || end < start || end > source.length) return;
  const splitsPair = (at) =>
    /[\uD800-\uDBFF]/.test(source[at - 1]) && /[\uDC00-\uDFFF]/.test(source[at]);
  if (splitsPair(start) || splitsPair(end)) return;
  return { start, end, text: value.replace(/\r\n?|\n/g, eol) };
}

export function relative(url) {
  if (typeof url !== "string") return;
  try {
    const path = decodeURIComponent(url.split(/[?#]/)[0]);
    if (
      path &&
      !/^[\/]|[:\\\x00-\x1f]/.test(path) &&
      !path.split("/").includes("..")
    )
      return path;
  } catch {}
}

export function safeDecode(str) {
  if (typeof str !== "string") return "";
  try {
    return decodeURIComponent(str);
  } catch {
    return str;
  }
}

export function slugify(text) {
  if (typeof text !== "string") return "";
  return text
    .replace(/<[^>]*>/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/[\s-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toPosInt(raw) {
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= 1 ? n : undefined;
}

export function parseLineSpec(pathPart, fragment = "") {
  let cleanPath = pathPart;
  let remainingFragment = fragment;
  let line;

  const fragMatch = /^L(\d+)(?:C(\d+))?(?:-L?(\d+)(?:C(\d+))?)?$/i.exec(
    remainingFragment,
  );
  const valid = (m) => m && m.slice(1).every((n) => n === undefined || toPosInt(n));
  if (valid(fragMatch)) {
    const startLine = toPosInt(fragMatch[1]);
    const startCol = toPosInt(fragMatch[2]) ?? 1;
    const endLine = toPosInt(fragMatch[3]) ?? startLine;
    const endCol = fragMatch[3] ? toPosInt(fragMatch[4]) : startCol;
    if (startLine) {
      line = { startLine, startCol, endLine, endCol };
      remainingFragment = "";
    }
  }

  // Avoid splitting Windows drive prefix like C:\path or C:/path.
  const prefix = /^[a-zA-Z]:[\\/]/.test(cleanPath) ? cleanPath.slice(0, 2) : "";
  const body = prefix ? cleanPath.slice(2) : cleanPath;
  const suffixMatch = /:(\d+)(?::(\d+))?(?:-(\d+)(?::(\d+))?)?$/.exec(body);
  if (valid(suffixMatch)) {
    const startLine = toPosInt(suffixMatch[1]);
    if (startLine) {
      cleanPath = prefix + body.slice(0, suffixMatch.index);
      if (!line) {
        const startCol = toPosInt(suffixMatch[2]) ?? 1;
        const endLine = toPosInt(suffixMatch[3]) ?? startLine;
        const endCol = suffixMatch[3] ? toPosInt(suffixMatch[4]) : startCol;
        line = { startLine, startCol, endLine, endCol };
      }
    }
  }

  return { path: cleanPath, fragment: remainingFragment, line };
}

export function isWithin(candidate, root) {
  if (!root) return false;
  const rel = pathRelative(resolve(root), resolve(candidate));
  return rel === "" || (rel !== ".." && !rel.startsWith(".." + sep) && !isAbsolute(rel));
}

const dataBitmapPattern =
  /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[a-z0-9+/]+=*$/i;
const imageExtPattern = /\.(?:png|jpe?g|gif|webp|svg|avif|bmp|ico)$/i;
const winDrivePattern = /^[a-zA-Z]:[\\/]/;

function unwrapRawUrl(rawUrl) {
  if (typeof rawUrl !== "string") return "";
  let raw = rawUrl.trim();
  if (raw.length >= 2 && raw.startsWith("<") && raw.endsWith(">")) {
    raw = raw.slice(1, -1).trim();
  }
  return raw;
}

export function resolveLink(
  rawUrl,
  { docDir, workspaceRoots = [], trusted = true } = {},
) {
  const raw = unwrapRawUrl(rawUrl);
  if (!raw || /[\x00-\x1f]/.test(raw) || raw.startsWith("//")) return;

  if (raw.startsWith("#")) {
    return { kind: "anchor", fragment: safeDecode(raw.slice(1)) };
  }

  if (/^(?:https?:\/\/|mailto:)/i.test(raw)) {
    try {
      const url = new URL(raw);
      if (url.username || url.password) return;
    } catch {
      return;
    }
    return { kind: "external", url: raw };
  }

  const isFileUrl = /^file:\/\//i.test(raw);
  const lineSuffixScheme = /^[^:/?#]+:\d+(?::\d+)?(?:-\d+(?::\d+)?)?(?:[?#]|$)/;
  if (
    !isFileUrl &&
    /^(?:javascript|vbscript|data|blob|command|vscode|vscode-insiders|about):/i.test(
      raw,
    )
  ) {
    return;
  }
  if (
    !isFileUrl &&
    !winDrivePattern.test(raw) &&
    /^[a-z][a-z0-9+.-]*:/i.test(raw) &&
    !lineSuffixScheme.test(raw)
  ) {
    return;
  }

  let fsPath;
  let rawFragment = "";
  let isPosixAbs = false;

  if (isFileUrl) {
    let parsedUrl;
    try {
      parsedUrl = new URL(raw);
      if (parsedUrl.hostname && parsedUrl.hostname !== "localhost") return;
      rawFragment = safeDecode(parsedUrl.hash.slice(1));
      parsedUrl.hash = "";
      parsedUrl.search = "";
      fsPath = fileURLToPath(parsedUrl);
    } catch {
      return;
    }
    if (/[\x00-\x1f]/.test(fsPath)) return;
  } else {
    const hashIdx = raw.indexOf("#");
    let beforeHash = hashIdx >= 0 ? raw.slice(0, hashIdx) : raw;
    rawFragment = hashIdx >= 0 ? safeDecode(raw.slice(hashIdx + 1)) : "";
    const queryIdx = beforeHash.indexOf("?");
    if (queryIdx >= 0) beforeHash = beforeHash.slice(0, queryIdx);
    fsPath = safeDecode(beforeHash);
    if (!fsPath || /[\x00-\x1f]/.test(fsPath)) return;
    isPosixAbs = fsPath.startsWith("/");
  }

  // Reject network shares after decoding, including mixed separators.
  if (/^[\\/]{2}/.test(fsPath)) return;
  const { path: cleanPath, fragment, line } = parseLineSpec(fsPath, rawFragment);
  if (!cleanPath) {
    return rawFragment ? { kind: "anchor", fragment } : undefined;
  }

  const roots = workspaceRoots.filter(Boolean).map((r) => resolve(r));
  let candidates = [];
  if (isFileUrl) {
    candidates = [normalize(cleanPath)];
  } else if (isPosixAbs) {
    const stripped = cleanPath.replace(/^\/+/, "");
    candidates = [
      resolve(cleanPath),
      ...roots.map((r) => resolve(r, stripped)),
    ];
  } else if (winDrivePattern.test(cleanPath) || isAbsolute(cleanPath)) {
    candidates = [resolve(cleanPath)];
  } else {
    if (!docDir) return;
    candidates = [resolve(docDir, cleanPath)];
  }

  candidates = [...new Set(candidates)];
  if (!trusted) {
    candidates = candidates.filter(
      (c) => (docDir && isWithin(c, docDir)) || roots.some((r) => isWithin(c, r)),
    );
    if (!candidates.length) return;
  }

  return { kind: "local", candidates, fragment, line, raw };
}

export function resolveLocalImage(
  rawUrl,
  { docDir, workspaceRoots = [], trusted = true } = {},
) {
  const raw = unwrapRawUrl(rawUrl);
  if (!raw || /[\x00-\x1f]/.test(raw)) return;
  if (dataBitmapPattern.test(raw)) return { kind: "data", src: raw };
  const resolved = resolveLink(raw, { docDir, workspaceRoots, trusted });
  if (!resolved || resolved.kind !== "local") return;
  const imgCandidates = resolved.candidates.filter((c) =>
    imageExtPattern.test(c),
  );
  if (!imgCandidates.length) return;
  return { kind: "local", candidates: imgCandidates };
}

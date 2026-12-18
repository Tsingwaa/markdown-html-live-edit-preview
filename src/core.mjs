export const target = (uri) =>
  uri?.scheme === "file" &&
  /\.(?:md|markdown|mdown|mkd|mkdn|rmd|qmd|mdx|html?)$/i.test(uri.path);
export function canRedirect({ uri, enabled, dirty, active, text, manual }) {
  return enabled && target(uri) && !dirty && active && text && !manual;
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
  const [start, end] = ranges[id];
  if (start < 0 || end < start || end > source.length) return;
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

type Attributes = Readonly<Record<string, string | number | undefined>>;

export function escapeXml(value: string) {
  return value
    .toWellFormed()
    .replaceAll(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "�")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("\r", "&#13;")
    .replaceAll("\n", "&#10;")
    .replaceAll("\t", "&#9;");
}

export function tag(name: string, attrs: Attributes, body = "") {
  const attributes = Object.entries(attrs)
    .map(([key, value]) => (value === undefined ? "" : ` ${key}="${escapeXml(String(value))}"`))
    .join("");
  return body ? `<${name}${attributes}>${body}</${name}>` : `<${name}${attributes}/>`;
}

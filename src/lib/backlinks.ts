/** 解析內容中的 [[...]] 引用 */
export function parseLinks(content: string): string[] {
  const refs: string[] = [];
  const regex = /\[\[([^\]]+)\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    refs.push(match[1]);
  }
  return refs;
}

/** 解析 #tag */
export function parseTags(content: string): string[] {
  const tags: string[] = [];
  const words = content.split(/\s+/);
  for (const word of words) {
    if (word.startsWith('#')) {
      const tag = word.slice(1).replace(/[^a-zA-Z0-9_\u4e00-\u9fff-]/g, '');
      if (tag && !tags.includes(tag)) tags.push(tag);
    }
  }
  return tags;
}

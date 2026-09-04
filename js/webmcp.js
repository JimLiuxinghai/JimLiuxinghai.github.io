const modelContext = document.modelContext;

if (modelContext?.registerTool && !window.__blogWebMCP) {
  const controller = new AbortController();
  window.__blogWebMCP = controller;
  let indexPromise;

  function compact(value, limit) {
    const text = String(value || '').replace(/\s+/g, ' ').trim();
    return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
  }

  async function loadIndex() {
    indexPromise ||= fetch('/webmcp-content.json', { credentials: 'same-origin' }).then(async (response) => {
      if (!response.ok) throw new Error(`博客索引暂时不可用，HTTP ${response.status}`);
      return response.json();
    });
    return indexPromise;
  }

  function serialize(query, tag, posts) {
    const results = posts.map((post) => ({
      title: compact(post.title, 100),
      excerpt: compact(post.excerpt, 160),
      date: post.date,
      tags: post.tags,
      url: post.url,
    }));
    const payload = { query: query || null, tag: tag || null, count: results.length, results };
    while (JSON.stringify(payload).length > 1450 && payload.results.length > 1) payload.results.pop();
    payload.count = payload.results.length;
    return JSON.stringify(payload);
  }

  modelContext.registerTool({
    name: 'find_blog_posts',
    description: '按关键词或标签查找 Jimliu Blog 的可索引文章，返回发布日期、摘要、标签和文章链接。',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '可选关键词，例如 WebMCP、Codex、React 或部署。' },
        tag: { type: 'string', description: '可选标签；不区分大小写。' },
        maxResults: { type: 'integer', minimum: 1, maximum: 5, description: '返回 1 到 5 篇文章。' },
      },
    },
    annotations: { readOnlyHint: true, untrustedContentHint: false },
    execute: async ({ query = '', tag = '', maxResults = 5 } = {}) => {
      if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > 5) {
        throw new Error('maxResults 必须是 1 到 5 之间的整数。');
      }

      const normalizedQuery = compact(query, 120).toLocaleLowerCase('zh-CN');
      const normalizedTag = compact(tag, 60).toLocaleLowerCase('zh-CN');
      const { posts } = await loadIndex();
      const results = posts.filter((post) => {
        const tags = post.tags.map((value) => value.toLocaleLowerCase('zh-CN'));
        if (normalizedTag && !tags.includes(normalizedTag)) return false;
        if (!normalizedQuery) return true;
        return `${post.title} ${post.excerpt} ${post.tags.join(' ')}`.toLocaleLowerCase('zh-CN').includes(normalizedQuery);
      }).slice(0, maxResults);

      return serialize(query, tag, results);
    },
  }, { signal: controller.signal }).catch(() => {
    controller.abort();
    delete window.__blogWebMCP;
  });

  window.addEventListener('pagehide', () => controller.abort(), { once: true });
}

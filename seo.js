(function () {
  const cfg = window.JOBSYNC_SEO;
  if (!cfg) return;

  const page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const pageCfg = cfg.pages[page] || cfg.pages['index.html'];
  const base = (cfg.siteUrl || location.origin).replace(/\/$/, '');
  const siteName = cfg.siteName || 'JobSyncAI';

  function pageCanonical(extraQuery) {
    const file = page || 'index.html';
    return base + '/' + file + (extraQuery || (page === 'article.html' ? location.search : ''));
  }

  function upsertMeta(attr, key, content) {
    if (!content) return;
    let el = document.querySelector(`meta[${attr}="${key}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  }

  function upsertLink(rel, href) {
    if (!href) return;
    let el = document.querySelector(`link[rel="${rel}"]`);
    if (!el) {
      el = document.createElement('link');
      el.setAttribute('rel', rel);
      document.head.appendChild(el);
    }
    el.setAttribute('href', href);
  }

  function mergeKeywords(...parts) {
    const seen = new Set();
    const list = [];
    parts.flat().join(',').split(',').forEach(raw => {
      const k = raw.trim().toLowerCase();
      if (k && !seen.has(k)) {
        seen.add(k);
        list.push(raw.trim());
      }
    });
    return list.join(', ');
  }

  function buildArticleKeywords(blog) {
    const fromTags = (blog.tags || '')
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);
    const titleWords = (blog.title || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 3 && !['with', 'your', 'from', 'that', 'this', 'what', 'how'].includes(w))
      .slice(0, 8);
    const descWords = (blog.desc || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 4)
      .slice(0, 6);
    return mergeKeywords(
      cfg.globalKeywords,
      fromTags,
      titleWords,
      descWords,
      blog.author ? [blog.author + ' article'] : [],
      ['career blog', 'job search tips', 'JobSyncAI blog', pageCfg.keywords]
    );
  }

  function buildArticleDescription(blog) {
    const raw = (blog.desc || '').replace(/\s+/g, ' ').trim();
    if (raw.length >= 50) return raw.slice(0, 160);
    const title = blog.title || 'Career article';
    const tags = (blog.tags || '').replace(/,/g, ', ');
    return `Read "${title}" on JobSyncAI — career and job search insights${tags ? ' about ' + tags : ''}.`.slice(0, 160);
  }

  function applyPageSeo(overrides) {
    const o = { ...pageCfg, ...overrides };
    const title = o.title || siteName;
    const desc = o.description || '';
    const keywords = mergeKeywords(cfg.globalKeywords, o.keywords);
    const img = o.image || (base + '/og-default.jpg');
    const indexable = o.index !== false;
    const canon = o.canonical || pageCanonical(o.canonicalQuery);

    document.title = title;
    upsertMeta('name', 'description', desc);
    upsertMeta('name', 'keywords', keywords);
    upsertMeta('name', 'robots', indexable ? 'index, follow' : 'noindex, nofollow');
    upsertMeta('name', 'author', o.author || siteName);
    upsertMeta('name', 'theme-color', '#000000');
    upsertLink('canonical', canon);

    upsertMeta('property', 'og:type', o.type || 'website');
    upsertMeta('property', 'og:site_name', siteName);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', desc);
    upsertMeta('property', 'og:url', canon);
    upsertMeta('property', 'og:locale', cfg.locale || 'en_IN');
    if (img) upsertMeta('property', 'og:image', img);

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', desc);
    if (img) upsertMeta('name', 'twitter:image', img);
    if (cfg.twitterHandle) upsertMeta('name', 'twitter:site', cfg.twitterHandle);

    if (o.articleTags) {
      document.querySelectorAll('meta[property="article:tag"]').forEach(n => n.remove());
      String(o.articleTags).split(',').forEach(tag => {
        const t = tag.trim();
        if (!t) return;
        const el = document.createElement('meta');
        el.setAttribute('property', 'article:tag');
        el.setAttribute('content', t);
        document.head.appendChild(el);
      });
    }
  }

  function injectJsonLd(data) {
    const id = 'jobsync-jsonld-' + String(data['@type'] || 'data').toLowerCase().replace(/\W+/g, '');
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('script');
      el.type = 'application/ld+json';
      el.id = id;
      document.head.appendChild(el);
    }
    el.textContent = JSON.stringify(data);
  }

  if (page === 'index.html') {
    injectJsonLd({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: siteName,
      url: base + '/',
      description: pageCfg.description,
      potentialAction: {
        '@type': 'SearchAction',
        target: base + '/search.html',
        'query-input': 'required name=search_term_string'
      }
    });
    injectJsonLd({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: siteName,
      url: base + '/'
    });
  }

  applyPageSeo();

  window.buildArticleSeo = function (blog) {
    if (!blog) return null;
    const slug = encodeURIComponent(blog.id);
    const excerpt = buildArticleDescription(blog);
    const keywords = buildArticleKeywords(blog);
    return {
      title: (blog.title || 'Article') + ' | ' + siteName + ' Blog',
      description: excerpt,
      keywords,
      image: blog.image || undefined,
      canonical: base + '/article.html?id=' + slug,
      canonicalQuery: '?id=' + slug,
      type: 'article',
      articleTags: blog.tags || '',
      author: blog.author || siteName
    };
  };

  window.applyArticleSeo = function (blog) {
    if (!blog) return;
    const seo = window.buildArticleSeo(blog);
    if (!seo) return;
    applyPageSeo(seo);
    injectJsonLd({
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: blog.title,
      description: seo.description,
      image: blog.image || undefined,
      datePublished: blog.date,
      dateModified: blog.date,
      author: { '@type': 'Person', name: blog.author || siteName },
      publisher: { '@type': 'Organization', name: siteName },
      keywords: seo.keywords,
      mainEntityOfPage: { '@type': 'WebPage', '@id': seo.canonical }
    });
  };

  window.prefetchArticleSeo = async function () {
    if (page !== 'article.html') return;
    const id = new URLSearchParams(location.search).get('id');
    if (!id) return;
    try {
      const res = await fetch('/api/blogs/' + encodeURIComponent(id));
      if (res.ok) {
        const blog = await res.json();
        window.applyArticleSeo(blog);
      }
    } catch (e) {
      /* full list load will apply SEO later */
    }
  };

  if (page === 'article.html') {
    window.prefetchArticleSeo();
  }
})();

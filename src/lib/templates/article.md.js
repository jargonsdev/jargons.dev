import matter from "gray-matter";

export default function articleFileTemplate(article) {
  const {
    title,
    description,
    canonicalUrl,
    publishedAt,
    author,
    cover,
    tags,
    relatedWords,
    content,
  } = article;
  const frontmatter = {
    title,
    description,
    canonicalUrl,
    publishedAt,
    author: { ...author },
    cover: { url: cover.url, alt: cover.alt },
    tags,
    relatedWords,
  };
  if (!frontmatter.canonicalUrl?.trim()) delete frontmatter.canonicalUrl;
  for (const field of ["name", "github", "url"]) {
    if (!frontmatter.author[field]?.trim()) delete frontmatter.author[field];
  }

  return matter.stringify(content, frontmatter);
}

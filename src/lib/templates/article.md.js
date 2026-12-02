import matter from "gray-matter";

export default function articleFileTemplate(article) {
  const {
    title,
    description,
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
    publishedAt,
    author: { ...author },
    cover: { url: cover.url, alt: cover.alt },
    tags,
    relatedWords,
  };
  for (const field of ["name", "github", "url"]) {
    if (!frontmatter.author[field]?.trim()) delete frontmatter.author[field];
  }

  return matter.stringify(content, frontmatter);
}

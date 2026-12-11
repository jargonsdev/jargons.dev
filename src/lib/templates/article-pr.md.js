const title = `Article ($article_action): $article_title`;

const content = `## Article contribution

- **Title:** $article_title
- **Slug:** $article_slug
- **Credited author:** $article_author
- **Submitted by:** $article_submitter
- **Published date:** $article_published_at

## Description

$article_description

## Related dictionary words

$article_related_words

## Review checklist

- [ ] Confirm author attribution and permission
- [ ] Review image attribution and alt text
- [ ] Verify related dictionary slugs`;

export default { title, content };

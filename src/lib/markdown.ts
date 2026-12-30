import { satteri } from '@astrojs/markdown-satteri';

const renderer = satteri().createRenderer({ syntaxHighlight: false });

/** Renders a rich text field from front matter (Astro only renders the body itself). */
export async function markdownToHtml(source = ''): Promise<string> {
  return source ? (await (await renderer).render(source)).code : '';
}

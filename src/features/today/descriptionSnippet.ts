const URL_PATTERN = /\b(?:https?:\/\/|www\.)\S+/gi;
const PARAGRAPH_BREAK_PATTERN = /\n\s*\n/;
const WHITESPACE_PATTERN = /\s+/g;
const MAXIMUM_SNIPPET_LENGTH = 160;

/**
 * The start of a description, which is usually about the video; the rest tends to be links
 * and sponsors. Only the first paragraph is kept, without links, on one line.
 */
export function buildDescriptionSnippet(description: string | undefined): string {
  const firstParagraph = (description ?? '').split(PARAGRAPH_BREAK_PATTERN)[0] ?? '';
  const snippet = firstParagraph.replace(URL_PATTERN, ' ').replace(WHITESPACE_PATTERN, ' ').trim();

  return snippet.length > MAXIMUM_SNIPPET_LENGTH
    ? `${snippet.slice(0, MAXIMUM_SNIPPET_LENGTH).trimEnd()}…`
    : snippet;
}

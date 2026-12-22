/** A label for Mermaid, which reads quotation marks as the end of it. */
export const label = (text: string): string => `"${text.replaceAll('"', "”")}"`;

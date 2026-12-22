/** The direction most letters of a text run in, or `otherwise` when it has none. */
export function directionOf(text: string, otherwise: "ltr" | "rtl" = "ltr"): "ltr" | "rtl" {
  const sample = text.slice(0, 20_000);
  const all = sample.match(/\p{L}/gu)?.length ?? 0;
  if (all === 0) return otherwise;
  const rtl = sample.match(/[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/gu)?.length ?? 0;
  return rtl * 2 > all ? "rtl" : "ltr";
}

import type { Paper } from "@/db/papers";
import { LANGS, type Lang } from "@/text";

/** The paper itself: a picture, a PDF or the text of a letter. Pressing it opens the whole file. */
export function PaperFile({ paper, lang, read }: { paper: Pick<Paper, "id" | "name" | "type" | "words">; lang: Lang; /** it is being read just now */ read?: boolean }) {
  const t = LANGS[lang].paper, at = `/paper/${paper.id}/file`;
  return (
    <figure className={`paper ${read ? "is-read" : ""}`}>
      {paper.type.startsWith("image/")
        // eslint-disable-next-line @next/next/no-img-element -- a private file, never resized or cached by a third place
        ? <a href={at} target="_blank" rel="noreferrer" title={t.openBig}><img src={at} alt={t.picture(paper.name)} /></a>
        : paper.type === "application/pdf" ? <iframe src={at} title={t.picture(paper.name)} className="max-md:hidden" /> : <pre>{paper.words.trim()}</pre>}
      <figcaption><span className="min-w-0 break-all">{paper.name}</span>{paper.type !== "text/plain" && <a href={at} target="_blank" rel="noreferrer" className="link link-tall whitespace-nowrap">{t.openBig}</a>}</figcaption>
    </figure>
  );
}

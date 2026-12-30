import type { ReadError } from "@/core/read";
import type { SheetError } from "@/core/sheet-link";
import { LANGS, type Lang } from "@/text";

/** Why a sheet could not be opened, or was opened but not understood. */
export function sheetSays(error: SheetError | ReadError, lang: Lang): string {
  const { sheetError, error: read } = LANGS[lang].give;
  return error in sheetError ? sheetError[error as SheetError] : read[error as ReadError];
}

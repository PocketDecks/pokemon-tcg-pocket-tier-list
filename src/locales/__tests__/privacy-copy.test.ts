/** F37: the privacy paragraph must describe the actual browser persistence
 * (local storage on this device, surviving a reload) and the existing
 * clearing controls (the deck page Undo and clearing site data) in every
 * locale. The old memory-only wording is a defect, so its phrasings must be
 * absent everywhere. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const markers = {
  en: ["local storage", "clearing this site's data"],
  ja: ["ローカルストレージ", "データを消去"],
  de: ["lokalen Speicher", "Löschen der Daten"],
  fr: ["stockage local", "suppression des données"],
  es: ["almacenamiento local", "borrar los datos"],
  it: ["archiviazione locale", "cancellando i dati"],
  ko: ["로컬 저장소", "데이터를 지우면"],
  pt: ["armazenamento local", "limpar os dados"],
  ro: ["stocarea locală", "ștergerea datelor"],
  "zh-CN": ["本地存储", "清除本站点的数据"],
  "zh-TW": ["本機儲存", "清除本網站的資料"],
} satisfies Record<string, [string, string]>;

const memoryOnlyPhrasings = [
  "kept only in the page's memory",
  "ページのメモリにのみ",
  "nur im Arbeitsspeicher",
  "mémoire de la page",
  "memoria de la página",
  "memoria della pagina",
  "페이지 메모리",
  "memória da página",
  "memoria paginii",
  "页面的内存",
  "頁面的記憶體",
];

describe("privacy copy for the missing-cards marks (F37)", () => {
  for (const [locale, [storagePhrase, clearingPhrase]] of Object.entries(markers)) {
    it(`describes browser persistence and the clearing controls in ${locale}`, () => {
      const file = path.join(import.meta.dirname, "..", `${locale}_translation.json`);
      const data = JSON.parse(fs.readFileSync(file, "utf8"));
      const copy: string = data.privacyPage.cookies.missing;
      expect(copy).toContain(storagePhrase);
      expect(copy).toContain(clearingPhrase);
      for (const phrasing of memoryOnlyPhrasings) {
        expect(copy).not.toContain(phrasing);
      }
    });
  }
});

import { extractPlaceholders, placeholdersMatch } from "./placeholders";

describe("placeholders (постумова text.translate)", () => {
  it("витягує фігурні, ICU та HTML-плейсхолдери", () => {
    expect(
      extractPlaceholders("Hello {name}, <b>you</b> have {count} items"),
    ).toEqual(["<b>", "</b>", "{count}", "{name}"].sort());
  });

  it("збіг наборів — однакові плейсхолдери в будь-якому порядку", () => {
    expect(placeholdersMatch("Hi {a} and {b}", "{b} та {a} привіт")).toBe(true);
  });

  it("розбіжність — помилка, а не результат", () => {
    expect(placeholdersMatch("Hi {name}", "Привіт name")).toBe(false);
    expect(placeholdersMatch("Hi {name}", "Привіт {імʼя}")).toBe(false);
  });
});

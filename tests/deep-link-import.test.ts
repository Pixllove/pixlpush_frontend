import { describe, expect, it } from "vitest";
import { parseDeepLinks } from "@/lib/deep-link-import";

describe("parseDeepLinks", () => {
  it("reads plain links, name,link rows, a header and swapped columns", () => {
    expect(parseDeepLinks("Name,URL\nHome,app://home\napp://chat\n\napp://profile, Profile\nnot a link")).toEqual([
      { url: "app://home", name: "Home" },
      { url: "app://chat", name: null },
      { url: "app://profile", name: "Profile" },
      { url: "not a link", name: null },
    ]);
  });
});

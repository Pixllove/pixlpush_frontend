import { describe, expect, it } from "vitest";
import { isAnimatedGif, toWebpFile } from "@/lib/images/to-webp";

const gce = [0x21, 0xf9, 0x04, 0, 0, 0, 0, 0];
describe("toWebpFile", () => {
  it("detects animated GIFs", () => {
    expect(isAnimatedGif(new Uint8Array(gce))).toBe(false);
    expect(isAnimatedGif(new Uint8Array([...gce, ...gce]))).toBe(true);
  });
  it("keeps WebP and non-images as they are", async () => {
    const webp = new File(["x"], "a.webp", { type: "image/webp" });
    const pdf = new File(["x"], "a.pdf", { type: "application/pdf" });
    expect(await toWebpFile(webp)).toBe(webp);
    expect(await toWebpFile(pdf)).toBe(pdf);
  });
});

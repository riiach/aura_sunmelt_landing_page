import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";

const root = fileURLToPath(new URL("../", import.meta.url));
const flavors = ["mango", "peach", "grapefruit", "lychee", "grape"];
// The original 6K PNGs remain untouched. The WebGL textures preserve the
// entire 1.6:1 wrap, using smaller GPU buffers on phones/tablets.
for (const [variant, width] of [["mobile", 1536], ["desktop", 3072]]) {
    const output = path.join(root, "public/textures/verde", variant);
    await mkdir(output, { recursive: true });
    for (const flavor of flavors) {
        const original = path.join(root, "assets/verde", `VERDE_${flavor}_6K_wrap.png`);
        const info = await sharp(original).metadata();
        if (info.width !== 6144 || info.height !== 3840) throw new Error(`Unexpected label dimensions: ${flavor}`);
        await sharp(original).resize({ width }).webp({ quality: 94 }).toFile(path.join(output, flavor + ".webp"));
    }
}

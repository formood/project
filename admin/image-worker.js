/* Local libwebp WASM encoder; no image contents leave the browser. */
import createEncoder from "./vendor/webp/webp_enc.js";
import { defaultOptions } from "./vendor/webp/meta.js";

let encoder;
self.addEventListener("message", async ({ data }) => {
    try {
        encoder ||= createEncoder({ noInitialRun: true });
        const module = await encoder;
        const result = module.encode(new Uint8ClampedArray(data.pixels), data.width, data.height, {
            ...defaultOptions,
            quality: data.lossless ? 85 : 95,
            method: 4,
            lossless: data.lossless ? 1 : 0,
            near_lossless: 100,
            exact: 1,
            alpha_quality: 100,
            use_sharp_yuv: 1
        });
        if (!result || !result.byteLength) throw new Error("WebP encoding failed");
        const buffer = result.slice().buffer;
        self.postMessage({ buffer }, [buffer]);
    } catch (error) {
        self.postMessage({ error: error.message || "WebP encoding failed" });
    }
});

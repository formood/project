/* Original dimensions; never replace an original with a larger or invalid output. */
(() => {
    "use strict";
    const sourceURL = new URL("./image-worker.js", document.currentScript.src);
    const supported = new Set(["image/png", "image/jpeg"]);
    const MAX_PIXELS = 32_000_000;
    let worker;

    function canvasPixels(bitmap) {
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        try {
            const context = canvas.getContext("2d", { willReadFrequently: true });
            if (!context) throw new Error("Canvas unavailable");
            context.drawImage(bitmap, 0, 0);
            return context.getImageData(0, 0, bitmap.width, bitmap.height);
        } finally {
            canvas.width = canvas.height = 0;
        }
    }

    async function isAnimatedPNG(file) {
        if (file.type !== "image/png") return false;
        const bytes = new DataView(await file.arrayBuffer());
        for (let offset = 8; offset + 12 <= bytes.byteLength;) {
            const size = bytes.getUint32(offset);
            if (size > bytes.byteLength - offset - 12) return true;
            const type = bytes.getUint32(offset + 4);
            if (type === 0x6163544c) return true; // acTL
            if (type === 0x49444154 || type === 0x49454e44) return false; // IDAT / IEND
            offset += size + 12;
        }
        return true;
    }

    function encode(pixels, lossless) {
        return new Promise((resolve, reject) => {
            try {
                worker ||= new Worker(sourceURL, { type: "module" });
            } catch (error) { reject(error); return; }
            const active = worker;
            let timer;
            const cleanup = () => {
                clearTimeout(timer);
                active.removeEventListener("message", handleMessage);
                active.removeEventListener("error", handleError);
            };
            function handleError(error) {
                cleanup();
                active.terminate();
                worker = null;
                reject(new Error(error.message || "Image conversion failed"));
            }
            function handleMessage(event) {
                cleanup();
                if (event.data.error) reject(new Error(event.data.error));
                else resolve(event.data.buffer);
            }
            active.addEventListener("message", handleMessage);
            active.addEventListener("error", handleError);
            timer = setTimeout(() => handleError(new Error("Image conversion timed out")), 120000);
            // Keep the original pixels for lossless verification.
            const buffer = pixels.data.slice().buffer;
            try {
                active.postMessage({ pixels: buffer, width: pixels.width, height: pixels.height, lossless }, [buffer]);
            } catch (error) { handleError(error); }
        });
    }

    async function optimize(file, kind = "detail") {
        const unchanged = (reason) => ({ file, originalSize: file.size, mode: "original", reason });
        if (!supported.has(file.type)) return unchanged("기존 형식 유지");
        let bitmap, decoded;
        try {
            if (await isAnimatedPNG(file)) return unchanged("애니메이션 원본 유지");
            bitmap = await createImageBitmap(file);
            const { width, height } = bitmap;
            if (!width || !height || width > 16383 || height > 16383 || width * height > MAX_PIXELS) {
                return unchanged("대형 이미지 원본 유지");
            }
            const lossless = kind === "detail";
            const original = canvasPixels(bitmap);
            bitmap.close();
            bitmap = null;
            const buffer = await encode(original, lossless);
            if (buffer.byteLength >= file.size) return unchanged("원본이 더 작음");
            const output = new File([buffer], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" });
            decoded = await createImageBitmap(output);
            if (decoded.width !== width || decoded.height !== height) return unchanged("해상도 검증 실패");
            if (lossless) {
                const verified = canvasPixels(decoded).data;
                if (verified.length !== original.data.length || verified.some((value, index) => value !== original.data[index])) {
                    return unchanged("무손실 검증 실패");
                }
            }
            return { file: output, originalSize: file.size, width, height, mode: lossless ? "lossless" : "quality95" };
        } catch {
            return unchanged("변환 미지원 또는 실패 · 원본 유지");
        } finally {
            bitmap?.close();
            decoded?.close();
        }
    }

    window.PortfolioImages = { optimize };
})();

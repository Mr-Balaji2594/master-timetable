import { Font } from "@react-pdf/renderer";

let registered = false;

export const PDF_FONT_FAMILY = ["Helvetica", "NotoSansTamil"];

const NEEDS_FALLBACK_FONT = /[^\u0000-\u00FF\u2013\u2014]/;

export function fontFor(text) {
    return text && NEEDS_FALLBACK_FONT.test(String(text))
        ? { fontFamily: PDF_FONT_FAMILY }
        : undefined;
}

export function registerPdfFonts() {
    if (registered) return;
    registered = true;

    const origin =
        typeof window !== "undefined" ? window.location.origin : "";

    Font.register({
        family: "NotoSansTamil",
        fonts: [
            {
                src: `${origin}/fonts/NotoSansTamil-Regular.ttf`,
                fontWeight: "normal",
            },
            {
                src: `${origin}/fonts/NotoSansTamil-Bold.ttf`,
                fontWeight: "bold",
            },
        ],
    });
}

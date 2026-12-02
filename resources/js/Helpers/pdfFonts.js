import { Font } from "@react-pdf/renderer";

let registered = false;

export const PDF_FONT_FAMILY = ["Helvetica", "NotoSansTamil"];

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

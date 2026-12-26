import { useEffect, useState } from "react";
import QRCode from "qrcode";

export default function TotpQrCode({ uri, size = 180 }) {
    const [dataUrl, setDataUrl] = useState("");

    useEffect(() => {
        let active = true;
        if (!uri) {
            setDataUrl("");
            return undefined;
        }
        QRCode.toDataURL(uri, {
            width: size,
            margin: 2,
            color: { dark: "#111827", light: "#ffffff" },
        })
            .then((url) => {
                if (active) setDataUrl(url);
            })
            .catch(() => {
                if (active) setDataUrl("");
            });

        return () => {
            active = false;
        };
    }, [uri, size]);

    if (!dataUrl) return null;

    return (
        <div className="text-center mb-3">
            <img
                src={dataUrl}
                alt="Scan this QR code with your authenticator app"
                width={size}
                height={size}
                className="border rounded p-1 bg-white"
            />
        </div>
    );
}

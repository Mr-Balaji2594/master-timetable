import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "react-bootstrap";

export default function ActionGroup({ actions = [], maxVisible = 2 }) {
    const items = actions.filter(Boolean);
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState({ top: 0, right: 0 });
    const btnRef = useRef(null);
    const menuRef = useRef(null);

    useEffect(() => {
        if (!open) return;

        const handleOutside = (e) => {
            if (
                btnRef.current?.contains(e.target) ||
                menuRef.current?.contains(e.target)
            ) {
                return;
            }
            setOpen(false);
        };
        const handleEsc = (e) => {
            if (e.key === "Escape") setOpen(false);
        };
        const handleScroll = () => setOpen(false);

        document.addEventListener("mousedown", handleOutside);
        document.addEventListener("keydown", handleEsc);
        window.addEventListener("scroll", handleScroll, true);
        return () => {
            document.removeEventListener("mousedown", handleOutside);
            document.removeEventListener("keydown", handleEsc);
            window.removeEventListener("scroll", handleScroll, true);
        };
    }, [open]);

    if (items.length === 0) return null;

    const visible = items.slice(0, maxVisible);
    const overflow = items.slice(maxVisible);

    const toggleMenu = () => {
        if (open) {
            setOpen(false);
            return;
        }
        const rect = btnRef.current?.getBoundingClientRect();
        if (rect) {
            const menuHeightEstimate = overflow.length * 34 + 16;
            const openUpward = rect.bottom + menuHeightEstimate > window.innerHeight - 12;
            setPos({
                top: openUpward ? Math.max(8, rect.top - menuHeightEstimate) : rect.bottom + 4,
                right: Math.max(8, window.innerWidth - rect.right),
            });
        }
        setOpen(true);
    };

    return (
        <div className="d-flex gap-1 align-items-center flex-nowrap">
            {visible.map((act, idx) => (
                <Button
                    key={act.key || idx}
                    size="sm"
                    variant={act.variant || "outline-secondary"}
                    onClick={act.onClick}
                    title={act.label}
                    aria-label={act.label}
                >
                    {act.icon && <i className={`bi ${act.icon}`}></i>}
                </Button>
            ))}

            {overflow.length > 0 && (
                <>
                    <Button
                        ref={btnRef}
                        type="button"
                        size="sm"
                        variant="outline-secondary"
                        onClick={toggleMenu}
                        title="More actions"
                        aria-label="More actions"
                        aria-expanded={open}
                    >
                        <i className="bi bi-three-dots-vertical"></i>
                    </Button>
                    {open &&
                        createPortal(
                            <div
                                ref={menuRef}
                                className="dropdown-menu show shadow-sm"
                                style={{
                                    position: "fixed",
                                    top: `${pos.top}px`,
                                    right: `${pos.right}px`,
                                    left: "auto",
                                    zIndex: 1060,
                                    minWidth: 165,
                                }}
                            >
                                {overflow.map((act, idx) => {
                                    const isDanger = String(act.variant || "").includes("danger");
                                    const isSuccess = String(act.variant || "").includes("success");
                                    const isWarning = String(act.variant || "").includes("warning");
                                    const textClass = isDanger
                                        ? "text-danger"
                                        : isSuccess
                                          ? "text-success"
                                          : isWarning
                                            ? "text-warning"
                                            : "";
                                    return (
                                        <button
                                            key={act.key || idx}
                                            type="button"
                                            className={`dropdown-item d-flex align-items-center gap-2 small ${textClass}`}
                                            onClick={() => {
                                                setOpen(false);
                                                act.onClick?.();
                                            }}
                                        >
                                            {act.icon && <i className={`bi ${act.icon}`}></i>}
                                            <span>{act.label}</span>
                                        </button>
                                    );
                                })}
                            </div>,
                            document.body,
                        )}
                </>
            )}
        </div>
    );
}

import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
    "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors",
    {
        variants: {
            variant: {
                default:
                    "border-indigo-200 bg-indigo-50 text-indigo-800",
                secondary:
                    "border-slate-200 bg-slate-100 text-slate-700",
                success:
                    "border-emerald-200 bg-emerald-50 text-emerald-700",
                warning:
                    "border-amber-200 bg-amber-50 text-amber-800",
                destructive:
                    "border-red-200 bg-red-50 text-red-700",
                outline:
                    "border-slate-200 bg-transparent text-slate-600",
            },
        },
        defaultVariants: {
            variant: "default",
        },
    },
);

function Badge({ className, variant, ...props }) {
    return (
        <span className={cn(badgeVariants({ variant }), className)} {...props} />
    );
}

export { Badge, Badge as ShadcnBadge, badgeVariants };

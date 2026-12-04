import { forwardRef } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
    "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:pointer-events-none disabled:opacity-50 cursor-pointer border",
    {
        variants: {
            variant: {
                default:
                    "border-transparent bg-indigo-600 text-white shadow-xs hover:bg-indigo-700",
                destructive:
                    "border-transparent bg-red-600 text-white shadow-xs hover:bg-red-700",
                outline:
                    "border-slate-200 bg-white text-slate-800 shadow-xs hover:bg-slate-50",
                secondary:
                    "border-transparent bg-slate-100 text-slate-800 hover:bg-slate-200",
                ghost:
                    "border-transparent bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900",
            },
            size: {
                default: "h-9 px-3.5 py-2",
                sm: "h-8 rounded-md px-3 text-xs",
                lg: "h-10 rounded-md px-5 text-sm",
                icon: "h-8 w-8",
            },
        },
        defaultVariants: {
            variant: "default",
            size: "default",
        },
    },
);

const Button = forwardRef(
    ({ className, variant, size, asChild = false, type = "button", ...props }, ref) => {
        const Comp = asChild ? Slot : "button";
        return (
            <Comp
                type={asChild ? undefined : type}
                className={cn(buttonVariants({ variant, size, className }))}
                ref={ref}
                {...props}
            />
        );
    },
);
Button.displayName = "Button";

export { Button, Button as ShadcnButton, buttonVariants };

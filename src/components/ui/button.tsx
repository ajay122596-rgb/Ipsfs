import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all duration-200 select-none active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 disabled:saturate-[0.65] disabled:active:scale-100 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/40 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        // Sunset-coral pill with a subtle top highlight — follows the
        // theme tokens so it adapts to dark & light automatically
        default:
          "bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_1px_2px_rgba(20,8,6,0.24)] hover:bg-primary-hover",
        destructive:
          "bg-destructive text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_1px_2px_rgba(0,0,0,0.08)] hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/70 dark:hover:bg-destructive",
        // frosted glass outline button
        outline:
          "border border-black/[0.08] bg-white/60 text-foreground shadow-xs backdrop-blur-xl hover:bg-white/85 dark:border-white/[0.12] dark:bg-white/[0.06] dark:hover:bg-white/[0.10]",
        // frosted glass secondary button
        secondary:
          "border border-black/[0.06] bg-black/[0.045] text-secondary-foreground shadow-xs backdrop-blur-xl hover:bg-black/[0.07] dark:border-white/[0.08] dark:bg-white/[0.10] dark:hover:bg-white/[0.15]",
        ghost:
          "hover:bg-black/[0.05] dark:hover:bg-white/[0.08]",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-5 py-2 has-[>svg]:px-4",
        sm: "h-9 rounded-lg gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-12 px-6 text-base has-[>svg]:px-5",
        icon: "size-10 rounded-xl",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }

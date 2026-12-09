import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { Loader2Icon } from "lucide-react"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-xl border-[1.5px] border-transparent bg-origin-border bg-clip-border text-[15px] leading-5 font-semibold whitespace-nowrap transition-[background-color,border-color,box-shadow,filter,transform] duration-150 ease-out motion-reduce:transition-none outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-accent active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-[linear-gradient(180deg,color-mix(in_oklch,var(--primary),white_12%),var(--primary))] text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.22),0_1px_2px_rgb(18_24_38/0.18),0_6px_14px_-6px_rgb(51_64_201/0.55)] hover:brightness-[1.08] hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.26),0_2px_4px_rgb(18_24_38/0.18),0_10px_20px_-6px_rgb(51_64_201/0.6)] active:brightness-[0.92] active:shadow-[inset_0_1px_2px_rgb(18_24_38/0.3)]",
        outline:
          "border-border bg-card text-foreground shadow-[0_1px_2px_rgb(18_24_38/0.06)] hover:border-primary/40 hover:bg-accent/50 hover:shadow-[0_2px_6px_rgb(18_24_38/0.1)] active:bg-accent active:shadow-none aria-expanded:bg-accent",
        secondary:
          "bg-secondary text-secondary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.7),0_1px_2px_rgb(18_24_38/0.08)] hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_6%)] active:shadow-none aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        soft:
          "border-[color-mix(in_oklch,var(--primary),white_80%)] bg-accent text-accent-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.6),0_1px_2px_rgb(51_64_201/0.12)] hover:border-[color-mix(in_oklch,var(--primary),white_60%)] hover:bg-[color-mix(in_oklch,var(--accent),var(--primary)_10%)] active:shadow-none",
        danger:
          "bg-[linear-gradient(180deg,color-mix(in_oklch,var(--destructive),white_12%),var(--destructive))] text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_1px_2px_rgb(18_24_38/0.18),0_6px_14px_-6px_rgb(179_38_30/0.55)] hover:brightness-[1.08] active:brightness-[0.92] active:shadow-[inset_0_1px_2px_rgb(18_24_38/0.3)] focus-visible:border-destructive focus-visible:ring-status-overdue-soft",
        ghost:
          "text-primary hover:bg-accent active:bg-[color-mix(in_oklch,var(--accent),var(--primary)_12%)] aria-expanded:bg-accent",
        destructive:
          "border-destructive/30 bg-card text-destructive shadow-[0_1px_2px_rgb(18_24_38/0.06)] hover:border-destructive/60 hover:bg-status-overdue-soft hover:shadow-[0_2px_6px_rgb(179_38_30/0.18)] active:shadow-none focus-visible:border-destructive focus-visible:ring-status-overdue-soft",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-11 gap-2 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        compact:
          "relative h-9 gap-1.5 px-3.5 text-sm after:absolute after:inset-x-0 after:-inset-y-1 has-data-[icon=inline-start]:pl-3",
        row: "relative h-12 w-full gap-1.5 px-5 sm:h-9 sm:w-auto sm:px-3.5 sm:text-sm sm:after:absolute sm:after:inset-x-0 sm:after:-inset-y-1 has-data-[icon=inline-start]:pl-4 sm:has-data-[icon=inline-start]:pl-3",
        lg: "h-12 gap-2 px-5 text-[15px] has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        icon: "size-11",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

const chipVariants = cva(
  "relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border-[1.5px] bg-origin-border bg-clip-border px-3.5 text-[13px] leading-4 font-semibold tabular-nums whitespace-nowrap transition-[background-color,border-color,box-shadow,filter,transform] duration-150 ease-out motion-reduce:transition-none outline-none select-none active:scale-[0.97] after:absolute after:inset-x-0 after:-inset-y-1 focus-visible:ring-3 focus-visible:ring-accent [&_svg]:shrink-0",
  {
    variants: {
      selected: {
        true: "border-transparent bg-[linear-gradient(180deg,color-mix(in_oklch,var(--primary),white_12%),var(--primary))] text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.22),0_1px_2px_rgb(18_24_38/0.18),0_4px_10px_-4px_rgb(51_64_201/0.5)] hover:brightness-[1.08]",
        false: "border-border bg-card text-foreground shadow-[0_1px_2px_rgb(18_24_38/0.06)] hover:border-primary/40 hover:bg-accent/50",
      },
    },
    defaultVariants: {
      selected: false,
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  loading = false,
  disabled,
  children,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants> & { loading?: boolean }) {
  return (
    <ButtonPrimitive
      data-slot="button"
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={cn(buttonVariants({ variant, size, className }), loading && "disabled:opacity-100")}
      {...props}
    >
      {loading ? <Loader2Icon className="animate-spin" aria-hidden="true" /> : null}
      {children}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants, chipVariants }

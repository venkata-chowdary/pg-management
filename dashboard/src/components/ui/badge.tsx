import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { AlertTriangleIcon, CalendarIcon, CheckIcon, ClockIcon, EyeIcon, PauseIcon, UploadIcon } from "lucide-react"
import { cn } from "cn"

const badgeVariants = cva(
  "group/badge inline-flex h-7 w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-4xl border border-transparent px-2.5 text-[13px] leading-4 font-semibold whitespace-nowrap transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3.5!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        secondary:
          "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
        destructive:
          "bg-destructive/10 text-destructive focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:focus-visible:ring-destructive/40 [a]:hover:bg-destructive/20",
        outline:
          "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        ghost:
          "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",
        link: "text-primary underline-offset-4 hover:underline",
        pending: "bg-status-pending-soft text-status-pending",
        submitted: "bg-status-submitted-soft text-status-submitted",
        review: "bg-status-review-soft text-status-review",
        paid: "bg-status-paid-soft text-status-paid",
        overdue: "bg-status-overdue-soft text-status-overdue",
        paused: "border-[1.5px] border-input bg-card text-status-pending",
        upcoming: "border-input/50 bg-card text-muted-foreground",
        inactive: "bg-muted text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const statusIcons = {
  pending: ClockIcon,
  submitted: UploadIcon,
  review: EyeIcon,
  paid: CheckIcon,
  overdue: AlertTriangleIcon,
  paused: PauseIcon,
  upcoming: CalendarIcon,
}

function Badge({
  className,
  variant = "default",
  render,
  children,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  const StatusIcon = variant ? statusIcons[variant as keyof typeof statusIcons] : undefined

  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props,
      {
        children: (
          <>
            {StatusIcon ? <StatusIcon data-icon="inline-start" aria-hidden="true" /> : null}
            {children}
          </>
        ),
      }
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }

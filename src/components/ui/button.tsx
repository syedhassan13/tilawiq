import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

/**
 * Mushaf & Moonlight buttons: 3px corners, flat pigment.
 *  default  - lapis primary          outline - ink hairline
 *  gold     - gold-bright on lapis   link    - vermillion text
 */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-transparent text-[15px] font-semibold whitespace-nowrap transition-colors outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lapis active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-vermillion [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-lapis text-on-lapis hover:bg-lapis-deep [&_svg]:text-gold-bright",
        outline: "border-[1.5px] border-ink bg-transparent text-ink hover:bg-wash-row aria-expanded:bg-wash-row",
        secondary: "border-rule bg-transparent text-ink hover:bg-wash-row",
        gold: "bg-gold-bright text-lapis-deep hover:bg-gold-line",
        ghost: "text-ink hover:bg-wash-row aria-expanded:bg-wash-row",
        destructive: "border-[1.5px] border-vermillion bg-transparent text-vermillion hover:bg-wash-row",
        link: "h-auto px-1 py-3 text-vermillion hover:text-vermillion-deep",
      },
      size: {
        default: "h-11 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-8 gap-1 px-2.5 text-xs",
        sm: "h-10 gap-1.5 px-3 text-sm",
        lg: "h-12 px-5",
        icon: "size-11",
        "icon-xs": "size-8",
        "icon-sm": "size-10",
        "icon-lg": "size-12",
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
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }

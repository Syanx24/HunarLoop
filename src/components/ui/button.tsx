import { cva, type VariantProps } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
import { clsx } from "clsx";
import type { ComponentProps } from "react";

const styles = cva("button inline-flex items-center justify-center gap-2", {
  variants: {
    variant: {
      filled: "filled",
      plain: "plain",
      outlined: "outlined",
      icon: "icon",
    },
  },
  defaultVariants: { variant: "plain" },
});

export function Button({
  className,
  variant,
  type = "button",
  ...props
}: ComponentProps<"button"> & VariantProps<typeof styles>) {
  return (
    <button
      type={type}
      className={twMerge(clsx(styles({ variant }), className))}
      {...props}
    />
  );
}

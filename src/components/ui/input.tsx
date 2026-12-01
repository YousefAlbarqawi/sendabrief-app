import * as React from "react";
import { cn } from "@/lib/utils";
import styles from "./input.module.css";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(styles.input, className)}
      ref={ref}
      {...props}
    />
  )
);
Input.displayName = "Input";

export { Input };

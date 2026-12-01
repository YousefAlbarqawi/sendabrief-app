"use client";

import { forwardRef, useCallback, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import styles from "./auth-form.module.css";

/**
 * A password field with a reveal toggle.
 *
 * Password fields are where signup forms lose people who did nothing wrong:
 * a masked field gives no way to check a mistyped character, so the only
 * recovery is to clear it and start again, and some share of those people
 * simply leave. A reveal control costs one button and removes that whole class
 * of abandonment. Paste is not blocked, so password managers keep working.
 */

type PasswordInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">;

/**
 * Ref-forwarding so a caller can move focus here. The signup form needs it to
 * send focus to the confirm field when the two passwords disagree: reporting
 * the error without moving focus leaves a keyboard user to hunt for the field
 * the message is about.
 */
const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput(
  props,
  ref
) {
  const [visible, setVisible] = useState(false);

  const toggle = useCallback(() => setVisible((v) => !v), []);

  return (
    <div className={styles.passwordWrap}>
      <Input {...props} ref={ref} type={visible ? "text" : "password"} />
      <button
        type="button"
        className={styles.passwordToggle}
        onClick={toggle}
        // The field is already labelled; this button needs its own name, and
        // it has to say what the action does rather than what the state is.
        aria-label={visible ? "Hide password" : "Show password"}
        // Never a submit target, and never a tab stop between the field and
        // the button people actually want to reach.
        tabIndex={-1}
      >
        {visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
      </button>
    </div>
  );
});

export default PasswordInput;

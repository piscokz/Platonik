import {
  useEffect,
  useRef,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";

interface RangeSliderProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onChange"> {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  variant?: "light" | "dark";
}

export function RangeSlider({
  value,
  min,
  max,
  step = 0.01,
  onChange,
  variant = "light",
  className = "",
  style,
  ...rest
}: RangeSliderProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.setProperty("--attr-min", String(min));
    el.style.setProperty("--attr-max", String(max));
    el.style.setProperty("--control-value", String(value));
  }, [value, min, max]);

  return (
    <input
      ref={inputRef}
      type="range"
      className={`studio-slider ${variant === "dark" ? "on-dark" : ""} ${className}`.trim()}
      min={min}
      max={max}
      step={step}
      value={value}
      style={style}
      onChange={(e) => {
        const next = Number(e.currentTarget.value);
        e.currentTarget.style.setProperty("--control-value", String(next));
        onChange(next);
      }}
      {...rest}
    />
  );
}

interface SwitchToggleProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onChange"> {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

const supportsNativeSwitch =
  typeof HTMLInputElement !== "undefined" &&
  "switch" in HTMLInputElement.prototype;

export function SwitchToggle({
  checked,
  onChange,
  className = "",
  ...rest
}: SwitchToggleProps) {
  return (
    <input
      type="checkbox"
      checked={checked}
      role={!supportsNativeSwitch ? "switch" : undefined}
      onChange={(e) => onChange(e.currentTarget.checked)}
      className={`studio-switch ${className}`.trim()}
      {...({ switch: "" } as Record<string, string>)}
      {...rest}
    />
  );
}

interface StudioDialogProps {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  theme?: "light" | "dark";
  className?: string;
  children: ReactNode;
}

export function StudioDialog({
  open,
  onClose,
  labelledBy,
  theme = "light",
  className = "",
  children,
}: StudioDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback light-dismiss for browsers lacking <dialog closedby="any"> (e.g. Safari).
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if ("closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        dialog.close();
      }
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      className={`studio-dialog ${theme === "dark" ? "dark" : ""} ${className}`.trim()}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
        onClose();
      }}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      {open ? children : null}
    </dialog>
  );
}

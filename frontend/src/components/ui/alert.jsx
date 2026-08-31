import * as React from "react"
import { cn } from "@/lib/utils"

function Alert({ className, variant = "error", ...props }) {
  const styles = {
    error: "bg-rose-50 text-rose-700 border-rose-200",
    success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  }
  return (
    <div
      className={cn(
        "rounded-md border px-4 py-2.5 text-sm font-medium animate-fade-in",
        styles[variant],
        className
      )}
      {...props}
    />
  )
}

export { Alert }

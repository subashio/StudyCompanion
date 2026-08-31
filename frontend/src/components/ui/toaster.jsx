import { Toaster as HotToaster } from "react-hot-toast";

// Central place to configure toast styling so it matches the rest of the
// shadcn-style UI. Rendered once near the root in main.jsx; individual
// pages just `import { toast } from "react-hot-toast"` and call
// toast.success(...) / toast.error(...) / toast(...) wherever needed.
export default function Toaster() {
  return (
    <HotToaster
      position="top-center"
      gutter={8}
      toastOptions={{
        duration: 3500,
        style: {
          background: "hsl(var(--card))",
          color: "hsl(var(--foreground))",
          border: "1px solid hsl(var(--border))",
          borderRadius: "0.75rem",
          padding: "10px 14px",
          fontSize: "13.5px",
          fontWeight: 500,
          boxShadow:
            "0 1px 2px 0 rgba(30,27,75,0.04), 0 4px 16px -4px rgba(30,27,75,0.08)",
        },
        success: {
          iconTheme: { primary: "#10b981", secondary: "#ffffff" },
        },
        error: {
          iconTheme: { primary: "#e11d48", secondary: "#ffffff" },
        },
      }}
    />
  );
}

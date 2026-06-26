"use client";

import { Toaster } from "sonner";

export function AppToaster() {
  return (
    <Toaster
      theme="dark"
      richColors
      position="top-right"
      toastOptions={{
        className: "bg-zinc-900 border border-zinc-700 text-zinc-100",
      }}
    />
  );
}


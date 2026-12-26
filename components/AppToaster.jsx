"use client";

import { Toaster } from "sonner";

/** Toast notifications (sonner), styled with the app's theme tokens. */
export default function AppToaster() {
  return (
    <Toaster
      position="bottom-right"
      closeButton
      toastOptions={{
        classNames: {
          toast: "!bg-card !text-foreground !border !border-foreground !rounded-none !shadow-none !font-sans",
          description: "!text-muted-foreground",
          success: "[&_[data-icon]]:!text-green-500",
          error: "[&_[data-icon]]:!text-destructive",
        },
      }}
    />
  );
}

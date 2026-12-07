import { AlertCircle, Loader2 } from "lucide-react";

/** Full-width loading spinner for a page section. */
export function PageLoading({ label = "Loading" }) {
  return (
    <div role="status" className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" />
      {label}…
    </div>
  );
}

/** Error message for a page section. */
export function PageError({ message }) {
  return (
    <div role="alert" className="mx-auto my-16 flex max-w-md items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
      <p>{message}</p>
    </div>
  );
}

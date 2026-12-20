"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useVisualViewportHeight } from "@/app/hooks/useVisualViewportHeight";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: React.ReactNode;
}

// Slides up from the bottom edge on mobile, centered from md up. Opened by touch, Base UI
// focuses the sheet itself, so the keyboard stays closed until the user taps an input.
export function BottomSheet({ open, onOpenChange, title, children }: Props) {
  // iOS does not shrink the page when the keyboard opens: the sheet sits at the bottom of
  // the visible area so its inputs and button stay above the keyboard.
  const viewportHeight = useVisualViewportHeight();

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/40 transition-opacity duration-200 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0" />
        <Dialog.Viewport
          className="fixed inset-x-0 top-0 z-50 flex items-end justify-center pt-6 md:items-center md:p-4"
          style={{ height: viewportHeight ?? "100dvh" }}
        >
          <Dialog.Popup className="max-h-full w-full overflow-y-auto rounded-t-2xl bg-card px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl outline-none transition-[opacity,translate,scale] duration-200 data-[starting-style]:translate-y-full data-[ending-style]:translate-y-full motion-reduce:transition-none md:max-w-md md:rounded-2xl md:pt-4 md:pb-4 md:data-[starting-style]:translate-y-0 md:data-[starting-style]:scale-95 md:data-[starting-style]:opacity-0 md:data-[ending-style]:translate-y-0 md:data-[ending-style]:scale-95 md:data-[ending-style]:opacity-0">
            <div
              aria-hidden
              className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted-foreground/30 md:hidden"
            />
            <Dialog.Title className="mb-4 text-lg font-semibold text-foreground">
              {title}
            </Dialog.Title>
            {children}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

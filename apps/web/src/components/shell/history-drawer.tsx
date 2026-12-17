"use client";

import { IntentLink as Link } from "@/components/shell/intent-link";
import { Dialog } from "radix-ui";
import { CloseIcon, PencilIcon } from "@brandloop/ui/icons";
import { ChatHistory } from "@/components/chat/chat-history";

/**
 * Past conversations, kept in a drawer rather than a permanent column: opened from the bar (or ⌘B), closed by choosing
 * a conversation, pressing Esc or pressing outside.
 */
export function HistoryDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const close = () => onOpenChange(false);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[rgba(10,10,20,0.42)] data-[state=closed]:animate-[fade-out_180ms_var(--ease-out)_both] data-[state=open]:animate-[fade-in_240ms_var(--ease-out)_both]" />
        <Dialog.Content
          aria-describedby={undefined}
          data-lenis-prevent
          className="fixed inset-y-0 left-0 z-40 flex w-[min(340px,88vw)] flex-col border-r border-line-soft bg-ground data-[state=closed]:animate-[drawer-out_180ms_var(--ease-out)_both] data-[state=open]:animate-[drawer-in_400ms_var(--ease-out)_both]"
        >
          <div className="flex h-16 shrink-0 items-center justify-between gap-3 pl-6 pr-4">
            <Dialog.Title className="type-card-title text-text">History</Dialog.Title>
            <Dialog.Close
              aria-label="Close history"
              className="orbit-transition grid size-9 place-items-center rounded-full border border-line-control text-text hover:border-text"
            >
              <CloseIcon size={15} />
            </Dialog.Close>
          </div>
          <div className="px-4 pb-3">
            <Link
              href="/"
              onClick={close}
              className="orbit-transition flex h-10 items-center gap-2.5 rounded-pill border border-line-control px-4 text-[14px] font-medium text-text hover:border-text"
            >
              <PencilIcon size={15} aria-hidden="true" />
              New draft
            </Link>
          </div>
          <section aria-label="Chats" className="min-h-0 flex-1 overflow-y-auto px-3 pb-5 pt-1">
            <ChatHistory onNavigate={close} />
          </section>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

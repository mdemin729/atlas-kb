import { useMutation } from "@tanstack/react-query";
import { KeyRound, LogIn, LogOut, UserRound } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { Dialog, DialogBody, Popover, PopoverContent, PopoverTrigger, Tooltip } from "@/components/ui";
import { ROLE_LABELS, useBecome, useMe } from "@/lib/access";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ChangePasswordForm } from "@/pages/AccessPages";

/**
 * Who is using the app, at the foot of the sidebar: the account with its menu, a way to sign in
 * for a guest, and nothing but a note on an installation that has no accounts.
 */
export function AccountMenu({ compact }: { compact: boolean }) {
  const { data: me } = useMe();
  const become = useBecome();
  const [open, setOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const signOut = useMutation({
    mutationFn: (everywhere: boolean) => api.signOut(everywhere),
    onSuccess: () => become(),
    onError: (e) => toast.error("Could not sign out", { description: (e as Error).message }),
  });
  const button = "flex min-w-0 items-center gap-2 rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground";

  if (!me) return null;
  if (!me.accounts) return compact ? null : <span className="text-[11px] text-muted-foreground">Local, no accounts</span>;
  if (!me.user) {
    const link = (
      <Link to="/signin" aria-label="Sign in" className={cn(button, compact ? "size-10 justify-center" : "px-2 py-1.5 text-[13px] font-medium")}>
        <LogIn className="size-4 shrink-0" />
        {!compact && "Sign in"}
      </Link>
    );
    return compact ? <Tooltip label="Sign in" side="right">{link}</Tooltip> : link;
  }

  const user = me.user;
  const item = "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent [&_svg]:size-4 [&_svg]:text-muted-foreground";
  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={<button aria-label={`Account: ${user.username}`} className={cn(button, compact ? "size-10 justify-center" : "px-2 py-1.5 text-left")} />}
        >
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/12 text-primary">
            <UserRound className="size-3.5" />
          </span>
          {!compact && (
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[13px] font-medium text-foreground">{user.displayName}</span>
              <span className="block text-[11px]">{ROLE_LABELS[user.role]}</span>
            </span>
          )}
        </PopoverTrigger>
        <PopoverContent align="start" side={compact ? "right" : "top"} className="w-60 p-1.5">
          <div className="px-2.5 pb-2 pt-1.5 text-xs text-muted-foreground">
            Signed in as <span className="font-medium text-foreground">{user.username}</span>
          </div>
          <button
            className={item}
            onClick={() => {
              setOpen(false);
              setPasswordOpen(true);
            }}
          >
            <KeyRound /> Change password
          </button>
          <button className={item} onClick={() => signOut.mutate(false)}>
            <LogOut /> Sign out
          </button>
          <button className={item} onClick={() => signOut.mutate(true)}>
            <LogOut /> Sign out everywhere
          </button>
        </PopoverContent>
      </Popover>
      <Dialog open={passwordOpen} onOpenChange={setPasswordOpen} title="Change password" description="Every other browser of this account is signed out." className="max-w-md">
        <DialogBody className="pb-6">
          <ChangePasswordForm
            onDone={() => {
              setPasswordOpen(false);
              toast.success("Password changed");
            }}
          />
        </DialogBody>
      </Dialog>
    </>
  );
}

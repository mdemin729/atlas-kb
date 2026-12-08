import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound, Plus, UserRoundCheck, UserRoundX } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { AppSettings, CodeAccess, GuestAccess, User, UserRole } from "@shared/types";
import { Badge, Button, Dialog, DialogBody, DialogFooter, Field, Input, Segmented, Tooltip } from "@/components/ui";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ROLE_LABELS, useCan, useMe } from "@/lib/access";
import { api } from "@/lib/api";
import { useSettings, useUsers } from "@/lib/queries";
import { timeAgo } from "@/lib/utils";
import { SetupForm } from "@/pages/AccessPages";

// The part of Settings that says who may use the installation: the first administrator while there
// are no accounts, and afterwards the accounts and what a visitor without one may do.

const ROLES: { value: UserRole; text: string }[] = [
  { value: "member", text: "Reads the knowledge bases and asks questions." },
  { value: "editor", text: "Also adds repositories, composes systems, updates and deletes knowledge bases." },
  { value: "admin", text: "Also configures the agent, the connections and the accounts." },
];

const GUESTS: { value: GuestAccess; label: string; text: string }[] = [
  { value: "off", label: "Nothing", text: "Everyone signs in. Another agent needs the MCP token." },
  { value: "read", label: "Read", text: "Anyone who reaches this server reads the knowledge bases, in the app and over MCP." },
  { value: "ask", label: "Read and ask", text: "Anyone also asks questions, which costs usage: a limited number per address and hour." },
];

const CODE: { value: CodeAccess; label: string; text: string }[] = [
  { value: "off", label: "Nobody", text: "Answers come from the pages alone, in Ask and over MCP. Cheaper, and less exact on details." },
  { value: "members", label: "Signed in", text: "For whoever is signed in, and for an agent with the MCP token, an answer is checked against the clones of the repositories." },
  { value: "everyone", label: "Every reader", text: "Also for a visitor without an account who may read: they can be shown any file of any repository here." },
];

/**
 * Who gets answers that are checked against the code. Without accounts there is one user, and the
 * choice is whether the code is read at all.
 */
function CodeAccessSetting({ accounts }: { accounts: boolean }) {
  const queryClient = useQueryClient();
  const { data: settings } = useSettings();
  const save = useMutation({
    mutationFn: (codeAccess: CodeAccess) => api.saveSettings({ codeAccess }),
    onSuccess: (next: AppSettings) => queryClient.setQueryData(["settings"], next),
    onError: (e) => toast.error("Could not save", { description: (e as Error).message }),
  });
  const chosen = settings?.codeAccess ?? "members";
  const options = accounts
    ? CODE
    : [
        { value: "off" as const, label: "Off", text: "Answers come from the pages alone, in Ask and over MCP. Cheaper, and less exact on details." },
        { value: "members" as const, label: "On", text: "An answer is checked against the clones of the repositories, and another agent can search and read them over MCP." },
      ];
  // A word the server holds that this list does not offer (every reader, on an installation without accounts) reads as on.
  const value = options.some((option) => option.value === chosen) ? chosen : "members";
  return (
    <>
      <h3 className="text-sm font-semibold">Source code in answers</h3>
      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
        The pages summarise; the code has the details. Reading it makes an answer more exact and costs more usage per question.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Segmented id="code-access" value={value} onChange={(next) => next !== chosen && save.mutate(next)} options={options.map(({ value, label }) => ({ value, label }))} />
        <span className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground">{options.find((option) => option.value === value)?.text}</span>
      </div>
    </>
  );
}

/** A temporary password, shown once: the server keeps only its hash. */
function TemporaryPassword({ shown, onClose }: { shown: { user: User; password: string } | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <Dialog
      open={!!shown}
      onOpenChange={(open) => !open && (setCopied(false), onClose())}
      title={`Temporary password for ${shown?.user.username ?? ""}`}
      description="Give it to them now: it is not shown again. They choose their own password at the first sign-in."
      className="max-w-md"
    >
      <DialogBody>
        <div className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2.5">
          <code className="min-w-0 flex-1 select-all break-all font-mono text-sm">{shown?.password}</code>
          <Button
            variant="outline"
            size="sm"
            onClick={() => shown && void navigator.clipboard.writeText(shown.password).then(() => setCopied(true))}
          >
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="primary" onClick={() => (setCopied(false), onClose())}>
          Done
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

function RoleSelect({ value, onChange, disabled, label }: { value: UserRole; onChange: (role: UserRole) => void; disabled?: boolean; label: string }) {
  return (
    <Select value={value} disabled={disabled} onValueChange={(next) => next && next !== value && onChange(next)}>
      <SelectTrigger aria-label={label} className="w-40">
        <SelectValue>{(role: UserRole | null) => (role ? ROLE_LABELS[role] : "")}</SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} align="end" className="w-80">
        <SelectGroup>
          {ROLES.map((role) => (
            <SelectItem key={role.value} value={role.value}>
              <span>
                <span className="block font-medium">{ROLE_LABELS[role.value]}</span>
                <span className="block text-xs leading-relaxed text-muted-foreground">{role.text}</span>
              </span>
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

function AddUserDialog({ open, onOpenChange, onAdded }: { open: boolean; onOpenChange: (open: boolean) => void; onAdded: (user: User, password: string) => void }) {
  const queryClient = useQueryClient();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<UserRole>("member");
  const add = useMutation({
    mutationFn: () => api.addUser({ username: username.trim(), displayName: displayName.trim() || undefined, role }),
    onSuccess: ({ user, temporaryPassword }) => {
      void queryClient.invalidateQueries({ queryKey: ["users"] });
      onOpenChange(false);
      setUsername("");
      setDisplayName("");
      setRole("member");
      onAdded(user, temporaryPassword);
    },
    onError: (e) => toast.error("Could not add the account", { description: (e as Error).message }),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Add an account" description="The account gets a temporary password, which you pass on." className="max-w-md">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (username.trim().length >= 2) add.mutate();
        }}
      >
        <DialogBody className="grid gap-4 pb-5">
          <Field label="Username" hint="What they sign in with: letters, digits, dot, dash and underscore.">
            <Input autoFocus autoComplete="off" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} />
          </Field>
          <Field label="Name" hint="Optional. Shown in the app in place of the username.">
            <Input autoComplete="off" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </Field>
          <Field label="Role" hint={ROLES.find((r) => r.value === role)?.text}>
            <RoleSelect value={role} onChange={setRole} label="Role of the new account" />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={add.isPending} disabled={username.trim().length < 2}>
            Add
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

function UserRow({ user, self, onPassword }: { user: User; self: boolean; onPassword: (user: User, password: string) => void }) {
  const queryClient = useQueryClient();
  const update = useMutation({
    mutationFn: (patch: { role?: UserRole; disabled?: boolean }) => api.updateUser(user.id, patch),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["users"] }),
    onError: (e) => toast.error("Could not change the account", { description: (e as Error).message }),
  });
  const reset = useMutation({
    mutationFn: () => api.resetPassword(user.id),
    onSuccess: ({ temporaryPassword }) => {
      void queryClient.invalidateQueries({ queryKey: ["users"] });
      onPassword(user, temporaryPassword);
    },
    onError: (e) => toast.error("Could not reset the password", { description: (e as Error).message }),
  });
  const disabled = !!user.disabledAt;
  return (
    <li className="flex items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
          <span className={disabled ? "text-muted-foreground line-through" : undefined}>{user.displayName}</span>
          {self && <Badge tone="primary">you</Badge>}
          {disabled && <Badge>disabled</Badge>}
          {user.mustChangePassword && !disabled && <Badge tone="warning">temporary password</Badge>}
        </div>
        <div className="text-xs text-muted-foreground">
          {user.username} · added {timeAgo(user.createdAt)}
        </div>
      </div>
      {/* One's own role and account are changed by another administrator: nobody locks themselves out by a slip. */}
      <RoleSelect value={user.role} disabled={self || disabled || update.isPending} onChange={(role) => update.mutate({ role })} label={`Role of ${user.username}`} />
      <Tooltip label="Give a new temporary password and sign the account out">
        <Button variant="ghost" size="icon" className="size-8" disabled={self || disabled} loading={reset.isPending} onClick={() => reset.mutate()} aria-label={`Reset the password of ${user.username}`}>
          {!reset.isPending && <KeyRound />}
        </Button>
      </Tooltip>
      <Tooltip label={disabled ? "Let the account sign in again" : "Disable: the account is signed out and cannot sign in. What it made is kept."}>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          disabled={self}
          loading={update.isPending}
          onClick={() => update.mutate({ disabled: !disabled })}
          aria-label={disabled ? `Enable ${user.username}` : `Disable ${user.username}`}
        >
          {!update.isPending && (disabled ? <UserRoundCheck /> : <UserRoundX />)}
        </Button>
      </Tooltip>
    </li>
  );
}

export function AccessSettings() {
  const { data: me } = useMe();
  const manages = useCan("users.manage");
  const canSet = useCan("settings.manage");
  const queryClient = useQueryClient();
  const { data: settings } = useSettings();
  const { data: users = [] } = useUsers();
  const [setupOpen, setSetupOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [shown, setShown] = useState<{ user: User; password: string } | null>(null);
  const saveGuests = useMutation({
    mutationFn: (guestAccess: GuestAccess) => api.saveSettings({ guestAccess }),
    onSuccess: (next: AppSettings) => queryClient.setQueryData(["settings"], next),
    onError: (e) => toast.error("Could not save", { description: (e as Error).message }),
  });

  if (!me) return null;
  if (!me.accounts) {
    return (
      <>
        <p className="text-sm leading-relaxed text-muted-foreground">
          This installation has no accounts: it listens on this machine only, and whoever reaches it may do everything. Creating an administrator turns access
          control on. From then on changing anything needs an account, and you choose what a visitor without one may do.
        </p>
        <Button variant="outline" size="sm" className="mt-4" onClick={() => setSetupOpen(true)}>
          <Plus /> Create an administrator
        </Button>
        <Dialog
          open={setupOpen}
          onOpenChange={setSetupOpen}
          title="Create the administrator"
          description={
            <>
              The first account. The chats made so far become its chats. Should the password be lost, <code className="font-mono text-[13px]">npm run admin -- reset &lt;name&gt;</code> on the server gives a new one.
            </>
          }
          className="max-w-md"
        >
          <DialogBody className="pb-6">
            <SetupForm needsToken={me.setup === "token"} onDone={() => (setSetupOpen(false), toast.success("Access control is on"))} />
          </DialogBody>
        </Dialog>
        {canSet && (
          <div className="mt-6 border-t pt-5">
            <CodeAccessSetting accounts={false} />
          </div>
        )}
      </>
    );
  }
  if (!manages) return null;

  const guests = settings?.guestAccess ?? "off";
  return (
    <>
      <h3 className="text-sm font-semibold">Without an account</h3>
      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">What someone who is not signed in may do. Nobody changes anything without an account.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Segmented id="guest-access" value={guests} onChange={(value) => value !== guests && saveGuests.mutate(value)} options={GUESTS.map(({ value, label }) => ({ value, label }))} />
        <span className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground">{GUESTS.find((g) => g.value === guests)?.text}</span>
      </div>

      <div className="mt-6 border-t pt-5">
        <CodeAccessSetting accounts />
      </div>

      <div className="mt-6 flex items-center justify-between border-t pt-5">
        <div>
          <h3 className="text-sm font-semibold">Accounts</h3>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">An account is disabled, not deleted: its chats and what it made keep their owner.</p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
          <Plus /> Add
        </Button>
      </div>
      <ul className="mt-2 divide-y">
        {users.map((user) => (
          <UserRow key={user.id} user={user} self={user.id === me.user?.id} onPassword={(u, password) => setShown({ user: u, password })} />
        ))}
      </ul>
      <AddUserDialog open={addOpen} onOpenChange={setAddOpen} onAdded={(user, password) => setShown({ user, password })} />
      <TemporaryPassword shown={shown} onClose={() => setShown(null)} />
    </>
  );
}

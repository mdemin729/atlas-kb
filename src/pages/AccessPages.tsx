import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { Button, Field, Input } from "@/components/ui";
import { useBecome, useMe } from "@/lib/access";
import { api } from "@/lib/api";

// The pages someone sees before they are anyone to the server: signing in, making the first
// administrator, and replacing a temporary password.

export const MIN_PASSWORD_LENGTH = 10;

function Frame({ title, description, children, footer }: { title: string; description: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="bg-contours grid h-full place-items-center overflow-y-auto px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-5 flex items-center gap-2.5">
          <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
            <rect width="32" height="32" rx="9" className="fill-primary" />
            <g fill="none" stroke="var(--primary-foreground)" strokeWidth="1.7" strokeLinecap="round">
              <path d="M6 21c4-5 7-5 10-2s6 3 10-3" />
              <path d="M6 15c4-5 7-5 10-2s6 3 10-3" opacity=".65" />
              <path d="M6 27c4-5 7-5 10-2s6 3 10-3" opacity=".35" />
            </g>
          </svg>
          <span className="font-display text-[17px] font-semibold">Atlas</span>
        </div>
        <div className="rounded-2xl border bg-card p-6 shadow-soft">
          <h1 className="font-display text-xl font-semibold">{title}</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</p>
          <div className="mt-5">{children}</div>
        </div>
        {footer && <div className="mt-4 text-center text-[13px] text-muted-foreground">{footer}</div>}
      </div>
    </div>
  );
}

const Problem = ({ error }: { error: unknown }) =>
  error ? (
    <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-[13px] text-destructive">
      {(error as Error).message}
    </p>
  ) : null;

/** A new password, typed twice. Reports the password once both fields agree and it is long enough. */
export function NewPasswordFields({ value, onChange }: { value: string; onChange: (password: string, valid: boolean) => void }) {
  const [repeat, setRepeat] = useState("");
  const valid = (password: string, again: string) => password.length >= MIN_PASSWORD_LENGTH && password === again;
  return (
    <>
      <Field label="New password" hint={`At least ${MIN_PASSWORD_LENGTH} characters. A sentence is easier to keep than a jumble.`}>
        <Input type="password" autoComplete="new-password" value={value} onChange={(e) => onChange(e.target.value, valid(e.target.value, repeat))} />
      </Field>
      <Field label="Repeat it" hint={repeat && repeat !== value ? "The two are not the same yet." : undefined}>
        <Input
          type="password"
          autoComplete="new-password"
          value={repeat}
          onChange={(e) => {
            setRepeat(e.target.value);
            onChange(value, valid(value, e.target.value));
          }}
        />
      </Field>
    </>
  );
}

export function SignInPage({ canBrowse }: { canBrowse: boolean }) {
  const become = useBecome();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const signIn = useMutation({ mutationFn: () => api.signIn(username, password), onSuccess: (me) => become(me) });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (username.trim() && password) signIn.mutate();
  };
  return (
    <Frame
      title="Sign in"
      description="Accounts are made by an administrator of this installation."
      footer={canBrowse ? <Link to="/" className="underline-offset-4 hover:text-foreground hover:underline">Continue without signing in</Link> : undefined}
    >
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Username">
          <Input autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} />
        </Field>
        <Field label="Password">
          <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Problem error={signIn.error} />
        <Button type="submit" variant="primary" loading={signIn.isPending} disabled={!username.trim() || !password}>
          Sign in
        </Button>
      </form>
    </Frame>
  );
}

/** The form that makes the first administrator, on its own page or inside Settings. */
export function SetupForm({ needsToken, onDone }: { needsToken: boolean; onDone?: () => void }) {
  const become = useBecome();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [valid, setValid] = useState(false);
  const [token, setToken] = useState("");
  const setup = useMutation({
    mutationFn: () => api.setup({ username: username.trim(), password, token: needsToken ? token.trim() : undefined }),
    onSuccess: async (me) => {
      await become(me);
      onDone?.();
    },
  });
  const ready = username.trim().length >= 2 && valid && (!needsToken || !!token.trim());
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) setup.mutate();
      }}
      className="grid gap-4"
    >
      {needsToken && (
        <Field label="Setup token" hint="The server printed it in its log when it started. It proves that you run this installation.">
          <Input autoFocus autoComplete="off" spellCheck={false} className="font-mono" value={token} onChange={(e) => setToken(e.target.value)} />
        </Field>
      )}
      <Field label="Username" hint="Letters, digits, dot, dash and underscore.">
        <Input autoFocus={!needsToken} autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} />
      </Field>
      <NewPasswordFields
        value={password}
        onChange={(next, ok) => {
          setPassword(next);
          setValid(ok);
        }}
      />
      <Problem error={setup.error} />
      <Button type="submit" variant="primary" loading={setup.isPending} disabled={!ready}>
        Create the administrator
      </Button>
    </form>
  );
}

export function SetupPage() {
  return (
    <Frame title="Set up Atlas" description="This installation has no accounts yet. The first one is its administrator, who configures the agent and the connections and makes the other accounts.">
      <SetupForm needsToken />
    </Frame>
  );
}

/** The form that replaces one's own password; `current` is asked for again, as the server does. */
export function ChangePasswordForm({ onDone, submitLabel = "Change password" }: { onDone?: () => void; submitLabel?: string }) {
  const become = useBecome();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [valid, setValid] = useState(false);
  const change = useMutation({
    mutationFn: () => api.changePassword(current, password),
    onSuccess: async (me) => {
      await become(me);
      onDone?.();
    },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (current && valid) change.mutate();
      }}
      className="grid gap-4"
    >
      <Field label="Current password">
        <Input autoFocus type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <NewPasswordFields
        value={password}
        onChange={(next, ok) => {
          setPassword(next);
          setValid(ok);
        }}
      />
      <Problem error={change.error} />
      <Button type="submit" variant="primary" loading={change.isPending} disabled={!current || !valid}>
        {submitLabel}
      </Button>
    </form>
  );
}

export function TemporaryPasswordPage() {
  const { data: me } = useMe();
  const become = useBecome();
  const signOut = useMutation({ mutationFn: () => api.signOut(), onSuccess: () => become() });
  return (
    <Frame
      title="Choose your password"
      description={
        <>
          You are signed in as <b>{me?.user?.username}</b> with a temporary password, which whoever made the account has seen. Replace it with one of your own to go on.
        </>
      }
      footer={
        <button onClick={() => signOut.mutate()} className="underline-offset-4 hover:text-foreground hover:underline">
          Sign out
        </button>
      }
    >
      <ChangePasswordForm submitLabel="Save and continue" />
    </Frame>
  );
}

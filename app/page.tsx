import { redirect } from "next/navigation";
import { auth, signIn } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await auth();
  if (session?.user) redirect("/dashboard");

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="max-w-xl">
        <p className="mb-3 text-sm font-medium uppercase tracking-widest text-indigo-500">
          The Last-Minute Life Saver
        </p>
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Deadline Rescue
        </h1>
        <p className="mt-5 text-lg text-zinc-600 dark:text-zinc-300">
          Your other tools tell you what&apos;s due.{" "}
          <span className="font-semibold text-zinc-900 dark:text-white">
            Ours already started it.
          </span>
        </p>
        <p className="mt-3 text-sm text-zinc-500">
          A proactive multi-agent companion that watches your Gmail &amp; Calendar,
          detects at-risk deadlines, drafts the email + doc, books the focus block,
          and nudges you to finish — with one-tap approval.
        </p>

        <form
          className="mt-8"
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/dashboard" });
          }}
        >
          <button
            type="submit"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-indigo-600 px-7 text-base font-medium text-white transition-colors hover:bg-indigo-500"
          >
            Sign in with Google
          </button>
        </form>
        <p className="mt-4 text-xs text-zinc-400">
          You may see an &quot;unverified app&quot; screen — this app runs in OAuth
          Testing mode for the hackathon. Click Advanced → Continue.
        </p>
      </div>
    </main>
  );
}

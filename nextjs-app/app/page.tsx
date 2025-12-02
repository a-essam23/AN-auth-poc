import { auth, signIn, signOut } from "@/auth";

export default async function Home() {
  const session = await auth();

  return (
    <main className="min-h-screen p-8 bg-zinc-50 dark:bg-zinc-900">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-4xl font-bold mb-8 text-zinc-900 dark:text-zinc-50">
          Auth POC - Keycloak + Auth.js
        </h1>

        {session ? (
          <div className="space-y-6">
            <div className="p-6 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
              <h2 className="text-xl font-semibold mb-2 text-green-900 dark:text-green-100">
                Authenticated
              </h2>
              <p className="text-green-700 dark:text-green-300">
                Logged in as:{" "}
                <strong>{session.user?.email || session.user?.name}</strong>
              </p>
            </div>

            <details className="p-6 bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700">
              <summary className="cursor-pointer font-semibold text-zinc-900 dark:text-zinc-100">
                Session Data
              </summary>
              <pre className="mt-4 p-4 bg-zinc-100 dark:bg-zinc-900 rounded text-sm overflow-auto text-zinc-800 dark:text-zinc-200">
                {JSON.stringify(session, null, 2)}
              </pre>
            </details>

            <form
              action={async () => {
                "use server";
                await signOut();
              }}
            >
              <button
                type="submit"
                className="px-6 py-3 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors"
              >
                Sign out
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="p-6 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
              <p className="text-blue-700 dark:text-blue-300">
                You are not logged in.
              </p>
            </div>

            <form
              action={async () => {
                "use server";
                await signIn("keycloak");
              }}
            >
              <button
                type="submit"
                className="px-6 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors"
              >
                Sign in with Keycloak
              </button>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}

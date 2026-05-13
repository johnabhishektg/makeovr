# Convex backend

1. Create a Convex project and link this app: `npm run convex:dev` (or `npx convex dev`).
2. In the [Convex dashboard](https://dashboard.convex.dev), set **`CLERK_JWT_ISSUER_DOMAIN`** to your Clerk **Frontend API** URL (same value as in `.env.example`).
3. In [Clerk](https://dashboard.clerk.com), enable the Convex integration and add a JWT template named **`convex`**.
4. Copy the deployment URL into **`PUBLIC_CONVEX_URL`** in `.env.local` for SvelteKit.

After the first successful `convex dev`, regenerated `convex/_generated/*` may replace the committed stubs.

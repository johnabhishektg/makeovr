import type { AuthConfig } from 'convex/server'

// Set CLERK_JWT_ISSUER_DOMAIN in the Convex dashboard (and locally for `convex dev`).
// Use your Clerk Frontend API URL, e.g. https://your-instance.clerk.accounts.dev
// Clerk JWT template name must be "convex" when calling getToken({ template: 'convex' }).
export default {
	providers: [
		{
			domain: process.env.CLERK_JWT_ISSUER_DOMAIN!,
			applicationID: 'convex',
		},
	],
} satisfies AuthConfig

import { withClerkHandler } from 'svelte-clerk/server'
import { sequence } from '@sveltejs/kit/hooks'
import type { Handle } from '@sveltejs/kit'
import { building } from '$app/environment'
import { ConvexHttpClient } from 'convex/browser'
import { api } from '../convex/_generated/api.js'
import { PUBLIC_CLERK_PUBLISHABLE_KEY, PUBLIC_CONVEX_URL } from '$env/static/public'
import { CLERK_SECRET_KEY } from '$env/static/private'

const syncUser: Handle = async ({ event, resolve }) => {
	const auth = event.locals.auth()
	if (
		!building &&
		auth.isAuthenticated &&
		auth.userId &&
		!event.url.pathname.startsWith('/api/') &&
		PUBLIC_CONVEX_URL
	) {
		const token = await auth.getToken({ template: 'convex' }).catch(() => null)
		if (token) {
			const client = new ConvexHttpClient(PUBLIC_CONVEX_URL)
			client.setAuth(token)
			const claims = auth.sessionClaims as Record<string, unknown> | null | undefined
			const email =
				typeof claims?.email === 'string'
					? claims.email
					: typeof claims?.email_address === 'string'
						? claims.email_address
						: undefined
			client.mutation(api.users.getOrCreate, { email }).catch((err) => {
				console.error('[syncUser] Convex getOrCreate failed:', err)
			})
		}
	}

	return resolve(event)
}

export const handle = sequence(
	withClerkHandler({
		publishableKey: PUBLIC_CLERK_PUBLISHABLE_KEY,
		secretKey: CLERK_SECRET_KEY,
	}),
	syncUser,
)

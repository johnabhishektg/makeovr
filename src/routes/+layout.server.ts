import { buildClerkProps } from 'svelte-clerk/server'
import { PUBLIC_CLERK_PUBLISHABLE_KEY } from '$env/static/public'
import type { LayoutServerLoad } from './$types'

export const load: LayoutServerLoad = ({ locals, url }) => {
	const auth = locals.auth()
	const isPublicRoute =
		url.pathname.startsWith('/sign-in') || url.pathname.startsWith('/sign-up')

	return {
		clerkProps: {
			...buildClerkProps(auth),
			publishableKey: PUBLIC_CLERK_PUBLISHABLE_KEY,
		},
		isPublicRoute,
	}
}

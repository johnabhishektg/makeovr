import { query } from './_generated/server'

/** Unauthenticated smoke query for Convex connectivity. */
export const ping = query({
	args: {},
	handler: async () => ({ ok: true as const, service: 'makeovr' }),
})

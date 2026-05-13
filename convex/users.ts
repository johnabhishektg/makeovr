import { mutation, query } from './_generated/server'
import { v } from 'convex/values'

export const getOrCreate = mutation({
	args: {
		email: v.optional(v.string()),
	},
	handler: async (ctx, args) => {
		const identity = await ctx.auth.getUserIdentity()
		if (!identity) {
			throw new Error('Unauthenticated')
		}
		const clerkId = identity.subject

		const existing = await ctx.db
			.query('users')
			.withIndex('by_clerkId', (q) => q.eq('clerkId', clerkId))
			.unique()

		if (existing) {
			if (args.email && existing.email !== args.email) {
				await ctx.db.patch(existing._id, {
					email: args.email,
					updatedAt: new Date().toISOString(),
				})
				return await ctx.db.get(existing._id)
			}
			return existing
		}

		const now = new Date().toISOString()
		const id = await ctx.db.insert('users', {
			clerkId,
			email: args.email,
			createdAt: now,
			updatedAt: now,
		})
		return await ctx.db.get(id)
	},
})

export const viewer = query({
	args: {},
	handler: async (ctx) => {
		const identity = await ctx.auth.getUserIdentity()
		if (!identity) return null
		const clerkId = identity.subject
		return await ctx.db
			.query('users')
			.withIndex('by_clerkId', (q) => q.eq('clerkId', clerkId))
			.unique()
	},
})

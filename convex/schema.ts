import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export default defineSchema({
	users: defineTable({
		clerkId: v.string(),
		email: v.optional(v.string()),
		createdAt: v.string(),
		updatedAt: v.string(),
	}).index('by_clerkId', ['clerkId']),

	rooms: defineTable({
		userId: v.string(),
		name: v.string(),
		createdAt: v.string(),
		updatedAt: v.string(),
	}).index('by_userId', ['userId']),

	makeoverJobs: defineTable({
		userId: v.string(),
		roomId: v.id('rooms'),
		status: v.union(
			v.literal('pending'),
			v.literal('running'),
			v.literal('done'),
			v.literal('failed'),
		),
		createdAt: v.string(),
		updatedAt: v.string(),
	}).index('by_userId', ['userId']),
})

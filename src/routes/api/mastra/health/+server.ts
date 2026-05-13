import { getMastra } from '$lib/mastra.server'
import { json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'

export const GET: RequestHandler = async () => {
	const mastra = getMastra()
	return json({
		ok: true,
		mastra: Boolean(mastra),
		agents: ['room-makeover-agent']
	})
}

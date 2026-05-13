import { anthropicConfigPresent, replicateSmoke } from '$lib/effect/io.server'
import { Cause, Effect, Exit } from 'effect'
import { json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'

/** Optional smoke route for typed Effect + external IO (no secrets in response). */
export const GET: RequestHandler = async ({ url }) => {
	const mode = url.searchParams.get('mode') ?? 'anthropic'
	const program = mode === 'replicate' ? replicateSmoke : anthropicConfigPresent
	const exit = await Effect.runPromiseExit(program)
	if (Exit.isFailure(exit)) {
		return json({ ok: false, error: Cause.pretty(exit.cause) }, { status: 503 })
	}
	return json({ ok: true, mode })
}

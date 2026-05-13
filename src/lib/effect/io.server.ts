import { Data, Effect } from 'effect'

export class MissingEnvError extends Data.TaggedError('MissingEnvError')<{
	readonly name: string
}> {}

export class ExternalRequestError extends Data.TaggedError('ExternalRequestError')<{
	readonly message: string
	readonly cause?: unknown
}> {}

/** Resolve an env var or fail with a typed error (server-side). */
export const requireEnv = (name: string) =>
	Effect.gen(function* () {
		const v = process.env[name]
		if (!v?.trim()) {
			return yield* Effect.fail(new MissingEnvError({ name }))
		}
		return v
	})

/** Example Effect pipeline: list Replicate models (validates token shape only). */
export const replicateSmoke = Effect.gen(function* () {
	const token = yield* requireEnv('REPLICATE_API_TOKEN')
	return yield* Effect.tryPromise({
		try: async () => {
			const res = await fetch('https://api.replicate.com/v1/models', {
				headers: {
					Authorization: `Bearer ${token}`,
				},
			})
			if (!res.ok) {
				throw new Error(`Replicate HTTP ${res.status}`)
			}
			return { ok: true as const, status: res.status }
		},
		catch: (e) =>
			new ExternalRequestError({
				message: e instanceof Error ? e.message : String(e),
				cause: e,
			}),
	})
})

/** Stub for Anthropic: only checks the key is present (avoid billing in CI smoke). */
export const anthropicConfigPresent = Effect.gen(function* () {
	yield* requireEnv('ANTHROPIC_API_KEY')
	return { ok: true as const }
})

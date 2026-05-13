<script lang="ts">
	import { useConvexClient } from 'convex-svelte'
	import { useClerkContext } from 'svelte-clerk/client'

	const convex = useConvexClient()
	const clerk = useClerkContext()

	$effect(() => {
		const session = clerk.session
		if (!session) {
			convex.setAuth(async () => null)
			return
		}
		convex.setAuth(async ({ forceRefreshToken }) => {
			const token = await session.getToken({
				template: 'convex',
				skipCache: forceRefreshToken,
			})
			return token
		})
	})
</script>

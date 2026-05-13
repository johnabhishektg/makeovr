<script lang="ts">
	import '../app.css'
	import favicon from '$lib/assets/favicon.svg'
	import { setupConvex } from 'convex-svelte'
	import { ClerkProvider } from 'svelte-clerk'
	import ConvexAuth from '$lib/convex/ConvexAuth.svelte'
	import { PUBLIC_CONVEX_URL } from '$env/static/public'

	let { data, children } = $props()

	if (PUBLIC_CONVEX_URL) {
		setupConvex(PUBLIC_CONVEX_URL)
	}
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>makeovr.</title>
</svelte:head>

<ClerkProvider {...data.clerkProps}>
	{#if PUBLIC_CONVEX_URL}
		<ConvexAuth />
	{/if}
	{@render children()}
</ClerkProvider>

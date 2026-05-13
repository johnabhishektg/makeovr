<script lang="ts">
	import { SignIn } from 'svelte-clerk'
</script>

<main class="center">
	<SignIn fallbackRedirectUrl="/" forceRedirectUrl="/" />
</main>

<style>
	.center {
		display: flex;
		min-height: 100vh;
		align-items: center;
		justify-content: center;
		padding: 1.5rem;
	}
</style>

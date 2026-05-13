// See https://svelte.dev/docs/kit/types#app.d.ts
/// <reference types="svelte-clerk/env" />

declare global {
	namespace App {
		interface PageData {
			isPublicRoute?: boolean
			clerkProps?: Record<string, unknown>
		}
	}
}

export {}

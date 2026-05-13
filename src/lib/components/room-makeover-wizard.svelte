<script lang="ts">
	import { useClerkContext, Show, UserButton, SignInButton } from 'svelte-clerk'
	import { Button } from '$lib/components/ui/button/index.js'
	import { resizeImageForUpload } from '$lib/resize-image-for-upload.js'

	type Step = 'upload' | 'suggestions' | 'loading' | 'output'

	const clerk = useClerkContext()

	// ── state ────────────────────────────────────────────────────────────────
	let step = $state<Step>('upload')
	let roomFile = $state<File | null>(null)
	let roomPreviewUrl = $state<string | null>(null)
	let fileInput: HTMLInputElement | undefined = $state()
	let isDragging = $state(false)

	interface Suggestion { id: string; text: string; checked: boolean }
	let suggestions = $state<Suggestion[]>([
		{ id: '1', text: 'Replace the outdated flush-mount ceiling light with a modern chandelier or a sleek track lighting system to improve ambient light quality.', checked: true },
		{ id: '2', text: 'Introduce a cohesive color palette by replacing the mismatched seating with a unified sofa set or using high-quality slipcovers.', checked: true },
		{ id: '3', text: 'Implement a cable management system for the computer desk to hide tangled wires and create a cleaner, more organized workspace.', checked: true },
		{ id: '4', text: 'Swap the small, repetitive wall art for a single large-scale statement piece or a curated gallery wall with consistent framing.', checked: true },
		{ id: '5', text: 'Replace the bulky, worn coffee table with a more contemporary design, such as a glass-top or mid-century modern wooden table, to open up the floor space.', checked: true },
	])
	let customIdea = $state('')

	const popularIdeas = [
		{ emoji: '💡', label: 'Better lighting' },
		{ emoji: '🌿', label: 'Add plants' },
		{ emoji: '🪑', label: 'Modern furniture' },
		{ emoji: '🖼', label: 'Add artwork' },
		{ emoji: '✨', label: 'Declutter' },
		{ emoji: '🎨', label: 'Change wall color' },
	]

	// loading
	let loadingProgress = $state(0)
	let loadingIndex = $state(0)
	let loadingInterval: ReturnType<typeof setInterval> | null = null
	let generateError = $state<string | null>(null)

	// output
	let generatedImageUrl = $state<string | null>(null)
	let downloadBusy = $state(false)

	interface Product { name: string; category: string; emoji: string; priceRange: string; store: string; reason: string }
	let products = $state<Product[]>([])

	// before-after slider
	let sliderPct = $state(50)
	let sliderContainer: HTMLDivElement | undefined = $state()
	let draggingSlider = $state(false)

	const stepIcons = ['✦', '◯', '◎', '◉', '●']

	// ── computed ──────────────────────────────────────────────────────────────
	let checkedCount = $derived(suggestions.filter((s) => s.checked).length)
	let checkedSuggestions = $derived(suggestions.filter((s) => s.checked))

	// ── handlers ──────────────────────────────────────────────────────────────
	function onFileSelected(e: Event) {
		const file = (e.currentTarget as HTMLInputElement).files?.[0]
		setFile(file)
	}

	function setFile(file: File | undefined) {
		if (roomPreviewUrl) URL.revokeObjectURL(roomPreviewUrl)
		if (!file || !file.type.startsWith('image/')) { roomFile = null; roomPreviewUrl = null; return }
		roomFile = file
		roomPreviewUrl = URL.createObjectURL(file)
	}

	function onDrop(e: DragEvent) {
		e.preventDefault()
		isDragging = false
		setFile(e.dataTransfer?.files[0])
	}

	function goToSuggestions() {
		if (!roomFile) return
		step = 'suggestions'
	}

	function startOver() {
		if (loadingInterval) { clearInterval(loadingInterval); loadingInterval = null }
		if (autoInterval) { clearInterval(autoInterval); autoInterval = null }
		step = 'upload'
		roomFile = null
		if (roomPreviewUrl) { URL.revokeObjectURL(roomPreviewUrl); roomPreviewUrl = null }
		loadingProgress = 0
		loadingIndex = 0
		sliderPct = 50
		generatedImageUrl = null
		generateError = null
		products = []
	}

	function addPopularIdea(label: string) {
		if (suggestions.some((s) => s.text === label)) return
		suggestions = [...suggestions, { id: Date.now().toString(), text: label, checked: true }]
	}

	function addCustomIdea() {
		const text = customIdea.trim()
		if (!text) return
		suggestions = [...suggestions, { id: Date.now().toString(), text, checked: true }]
		customIdea = ''
	}

	function toggleSuggestion(id: string) {
		suggestions = suggestions.map((s) => s.id === id ? { ...s, checked: !s.checked } : s)
	}

	function removeSuggestion(id: string) {
		suggestions = suggestions.filter((s) => s.id !== id)
	}

	const SLIDER_KEY_STEP = 5

	function onOutputKeydown(e: KeyboardEvent) {
		if (step !== 'output') return
		if (e.key === '+' || e.key === '=') {
			e.preventDefault()
			sliderPct = Math.min(100, sliderPct + SLIDER_KEY_STEP)
		} else if (e.key === '-' || e.key === '_') {
			e.preventDefault()
			sliderPct = Math.max(0, sliderPct - SLIDER_KEY_STEP)
		}
	}

	async function downloadGenerated() {
		if (!generatedImageUrl) return
		downloadBusy = true
		try {
			const res = await fetch(generatedImageUrl)
			const blob = await res.blob()
			const ext =
				blob.type.includes('jpeg') || blob.type.includes('jpg')
					? 'jpg'
					: blob.type.includes('png')
						? 'png'
						: 'png'
			const objectUrl = URL.createObjectURL(blob)
			const a = document.createElement('a')
			a.href = objectUrl
			a.download = `makeovr-${Date.now()}.${ext}`
			a.rel = 'noopener'
			a.click()
			URL.revokeObjectURL(objectUrl)
		} catch {
			/* ignore */
		} finally {
			downloadBusy = false
		}
	}

	async function generate() {
		if (!clerk.auth.userId) {
			clerk.clerk?.openSignIn({})
			return
		}
		step = 'loading'
		loadingProgress = 0
		loadingIndex = 0
		generateError = null
		generatedImageUrl = null

		// Animate progress toward 98% — slows exponentially so it never quite reaches it
		loadingInterval = setInterval(() => {
			const gap = 98 - loadingProgress
			loadingProgress += gap * 0.012
			loadingIndex = Math.min(
				Math.floor((loadingProgress / 98) * checkedSuggestions.length),
				checkedSuggestions.length - 1
			)
		}, 80)

		try {
			const form = new FormData()
			if (roomFile) {
				let imageToSend = roomFile
				try {
					imageToSend = await resizeImageForUpload(roomFile)
				} catch {
					/* use original */
				}
				form.append('image', imageToSend)
			}
			form.append('suggestions', JSON.stringify(checkedSuggestions.map((s) => s.text)))

			const res = await fetch('/api/generate', { method: 'POST', body: form })
			if (!res.ok) {
				let msg = `HTTP ${res.status}`
				const ct = res.headers.get('content-type') ?? ''
				if (ct.includes('application/json')) {
					try {
						const j = (await res.json()) as { message?: string }
						if (j?.message) msg = j.message
					} catch {
						/* fall through */
					}
				} else {
					const t = await res.text()
					if (t) {
						try {
							const j = JSON.parse(t) as { message?: string }
							if (j?.message) msg = j.message
						} catch {
							msg = t.slice(0, 500)
						}
					}
				}
				throw new Error(msg)
			}
			const data = await res.json()
			generatedImageUrl = data.imageUrl
			products = Array.isArray(data.products) ? data.products : []
		} catch (err) {
			generateError = err instanceof Error ? err.message : 'Generation failed'
			clearInterval(loadingInterval!)
			loadingInterval = null
			step = 'suggestions'
			return
		}

		// Snap to 100% and transition
		clearInterval(loadingInterval!)
		loadingInterval = null
		loadingProgress = 100
		loadingIndex = checkedSuggestions.length - 1
		setTimeout(() => { step = 'output' }, 500)
	}

	// before/after slider
	function onSliderPointerDown(e: PointerEvent) {
		draggingSlider = true
		;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
	}
	function onSliderPointerMove(e: PointerEvent) {
		if (!draggingSlider || !sliderContainer) return
		const rect = sliderContainer.getBoundingClientRect()
		sliderPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100))
	}
	function onSliderPointerUp() { draggingSlider = false }

	let autoReveal = $state(false)
	let autoDir = $state(1)
	let autoInterval: ReturnType<typeof setInterval> | null = null
	function toggleAutoReveal() {
		autoReveal = !autoReveal
		if (autoReveal) {
			autoInterval = setInterval(() => {
				sliderPct += autoDir * 0.5
				if (sliderPct >= 95) autoDir = -1
				if (sliderPct <= 5) autoDir = 1
			}, 16)
		} else {
			if (autoInterval) { clearInterval(autoInterval); autoInterval = null }
		}
	}
</script>

<svelte:window onkeydown={onOutputKeydown} />

<!-- ═══════════════════════════════════════════════════════════════════════ -->
<!-- STEP 1 — UPLOAD                                                         -->
<!-- ═══════════════════════════════════════════════════════════════════════ -->
{#if step === 'upload'}
<div class="min-h-screen flex flex-col items-center justify-center px-4 py-16 gap-10">
	<div class="text-center max-w-lg">
		<p class="text-5xl font-bold font-serif text-foreground mb-3 tracking-tight">makeovr.</p>
		<p class="text-muted-foreground text-base">Transform your space with AI. Upload a room photo<br/>and watch the magic happen.</p>
	</div>

	<!-- Drop zone -->
	<div
		class="w-full max-w-2xl rounded-2xl border-2 border-dashed p-8 flex flex-col items-center gap-6 transition-colors duration-200 bg-card shadow-sm"
		class:border-primary={isDragging}
		class:border-border={!isDragging}
		role="button"
		tabindex="0"
		aria-label="Upload room photo"
		ondragover={(e) => { e.preventDefault(); isDragging = true }}
		ondragleave={() => isDragging = false}
		ondrop={onDrop}
		onclick={() => fileInput?.click()}
		onkeydown={(e) => e.key === 'Enter' && fileInput?.click()}
	>
		<input bind:this={fileInput} type="file" accept="image/jpeg,image/png,image/webp" class="sr-only" onchange={onFileSelected} />

		{#if roomPreviewUrl}
			<img src={roomPreviewUrl} alt="Room preview" class="max-h-64 rounded-xl object-contain shadow" />
			<p class="text-sm text-muted-foreground">{roomFile?.name}</p>
		{:else}
			<!-- Room illustration -->
			<div class="relative text-foreground">
				<svg width="140" height="110" viewBox="0 0 140 110" fill="none" xmlns="http://www.w3.org/2000/svg" class="opacity-80">
					<!-- dashed border box -->
					<rect x="28" y="14" width="84" height="72" rx="4" stroke="currentColor" class="text-foreground" stroke-width="1.5" stroke-dasharray="5 3" fill="none"/>
					<!-- window -->
					<rect x="38" y="24" width="28" height="22" rx="2" stroke="currentColor" class="text-muted-foreground" stroke-width="1.5" fill="none"/>
					<line x1="52" y1="24" x2="52" y2="46" stroke="currentColor" class="text-muted-foreground" stroke-width="1.5"/>
					<line x1="38" y1="35" x2="66" y2="35" stroke="currentColor" class="text-muted-foreground" stroke-width="1.5"/>
					<!-- floor lamp -->
					<circle cx="96" cy="30" r="8" stroke="currentColor" class="text-muted-foreground" stroke-width="1.5" fill="none"/>
					<line x1="96" y1="38" x2="96" y2="72" stroke="currentColor" class="text-muted-foreground" stroke-width="1.5"/>
					<line x1="88" y1="72" x2="104" y2="72" stroke="currentColor" class="text-muted-foreground" stroke-width="1.5"/>
					<!-- sofa -->
					<rect x="36" y="60" width="52" height="18" rx="3" stroke="currentColor" class="text-muted-foreground" stroke-width="1.5" fill="none"/>
					<rect x="36" y="54" width="52" height="8" rx="2" stroke="currentColor" class="text-muted-foreground" stroke-width="1.5" fill="none"/>
					<!-- coffee table -->
					<rect x="46" y="82" width="32" height="12" rx="2" stroke="currentColor" class="text-muted-foreground" stroke-width="1.5" fill="none"/>
				</svg>
			</div>

			<!-- Upload button -->
			<button
				class="w-12 h-12 rounded-full flex items-center justify-center shadow-sm border border-border bg-muted text-foreground transition-transform hover:scale-105 active:scale-95"
				onclick={(e) => { e.stopPropagation(); fileInput?.click() }}
				aria-label="Choose file"
			>
				<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
					<polyline points="17 8 12 3 7 8"/>
					<line x1="12" y1="3" x2="12" y2="15"/>
				</svg>
			</button>

			<div class="text-center">
				<p class="font-semibold text-foreground text-lg">Drop your room photo here</p>
				<p class="text-muted-foreground text-sm mt-1">or click to browse from your device</p>
			</div>

			<div class="flex gap-2">
				{#each ['JPG','PNG','WEBP'] as fmt}
					<span class="px-3 py-1 rounded-full text-xs font-medium bg-muted text-muted-foreground border border-border">{fmt}</span>
				{/each}
			</div>
		{/if}
	</div>

	{#if roomFile}
		<Button onclick={goToSuggestions} class="px-8 py-3 text-base rounded-full bg-primary text-primary-foreground hover:bg-primary/90">
			Continue →
		</Button>
	{/if}

	<!-- Tips -->
	<div class="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
		<span class="flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-foreground/40 inline-block"></span>Well-lit photos work best</span>
		<span class="flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-foreground inline-block"></span>Show the full room</span>
		<span class="flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-foreground/40 inline-block"></span>Landscape orientation</span>
	</div>
</div>

<!-- ═══════════════════════════════════════════════════════════════════════ -->
<!-- STEP 2 — SUGGESTIONS                                                   -->
<!-- ═══════════════════════════════════════════════════════════════════════ -->
{:else if step === 'suggestions'}
<div class="min-h-screen flex flex-col bg-background">
	<!-- Header -->
	<header class="flex items-center justify-between px-6 py-3 border-b border-border/60 bg-card/80 backdrop-blur">
		<span class="font-semibold text-sm text-foreground">makeovr.</span>
		<div class="flex items-center gap-3">
			<Show when="signed-in">
				<UserButton />
			</Show>
			<Show when="signed-out">
				<SignInButton />
			</Show>
			<button onclick={startOver} class="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
				<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
				Start Over
			</button>
		</div>
	</header>

	<!-- Body: split -->
	<div class="flex flex-1 gap-0 overflow-hidden">
		<!-- Left: room preview -->
		<div class="flex-1 flex flex-col bg-card/60 border-r border-border/50">
			<div class="flex items-center justify-between px-4 py-2 border-b border-border/40 text-xs text-muted-foreground">
				<span>Room Preview</span>
				<div class="flex items-center gap-3">
					<button aria-label="Zoom out">
						<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
					</button>
					<span>100%</span>
					<button aria-label="Zoom in">
						<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
					</button>
					<button aria-label="Reset">
						<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
					</button>
				</div>
			</div>
			{#if roomPreviewUrl}
				<img src={roomPreviewUrl} alt="Your room" class="w-full h-full object-cover" />
			{/if}
		</div>

		<!-- Right: suggestions panel -->
		<div class="w-[420px] flex flex-col bg-card">
			{#if generateError}
				<div class="mx-5 mt-4 px-4 py-3 rounded-xl text-sm text-foreground bg-muted border border-border">
					⚠ {generateError}
				</div>
			{/if}
			<!-- Panel header -->
			<div class="flex items-center justify-between px-5 pt-5 pb-3">
				<div>
					<div class="flex items-center gap-2">
						<span class="text-foreground">✦</span>
						<h2 class="font-semibold text-base text-foreground">AI Suggestions</h2>
					</div>
					<p class="text-xs text-muted-foreground mt-0.5">Select the changes you'd like to apply</p>
				</div>
				<button
					class="flex items-center gap-1.5 text-xs border border-border rounded-full px-3 py-1.5 hover:bg-muted transition-colors text-muted-foreground"
					onclick={() => {
						suggestions = suggestions.map(s => ({ ...s, checked: !s.checked }))
					}}
				>
					<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
					Surprise me
				</button>
			</div>

			<!-- Suggestions list -->
			<div class="flex-1 overflow-y-auto px-5 space-y-3 pb-3">
				{#each suggestions as s (s.id)}
					<div
						class="relative flex items-start gap-3 rounded-2xl border p-4 cursor-pointer transition-all bg-card {s.checked ? 'border-primary border-l-4' : 'border-border'}"
						onclick={() => toggleSuggestion(s.id)}
						role="checkbox"
						aria-checked={s.checked}
						tabindex="0"
						onkeydown={(e) => e.key === ' ' && toggleSuggestion(s.id)}
					>
						<!-- Custom checkbox -->
						<div
							class="mt-0.5 w-6 h-6 rounded-full shrink-0 flex items-center justify-center transition-colors {s.checked ? 'bg-primary' : 'bg-muted border-[1.5px] border-border'}"
						>
							{#if s.checked}
								<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
							{/if}
						</div>
						<p class="text-sm text-foreground leading-snug flex-1">{s.text}</p>
					</div>
				{/each}

				<!-- Add custom idea -->
				<div class="flex items-center gap-2 rounded-2xl border border-border px-4 py-3">
					<div class="w-6 h-6 rounded-full border-2 border-dashed border-border flex items-center justify-center shrink-0">
						<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
					</div>
					<input
						bind:value={customIdea}
						placeholder="Add your own idea..."
						class="flex-1 text-sm bg-transparent outline-none text-foreground placeholder:text-muted-foreground"
						onkeydown={(e) => e.key === 'Enter' && addCustomIdea()}
					/>
					{#if customIdea.trim()}
						<button onclick={addCustomIdea} class="text-xs font-medium text-primary">Add</button>
					{/if}
				</div>
			</div>

			<!-- Popular ideas -->
			<div class="px-5 pb-3">
				<p class="text-xs text-muted-foreground mb-2">Popular ideas:</p>
				<div class="flex flex-wrap gap-2">
					{#each popularIdeas as idea}
						<button
							class="flex items-center gap-1.5 text-xs rounded-full px-3 py-1.5 border border-border bg-muted text-foreground hover:border-foreground transition-colors"
							onclick={() => addPopularIdea(idea.label)}
						>
							<span>{idea.emoji}</span>
							<span class="text-foreground/90">{idea.label}</span>
						</button>
					{/each}
				</div>
			</div>

			<!-- Bottom bar + generate -->
			<div class="border-t border-border px-5 py-4">
				<div class="flex items-center justify-between text-xs text-muted-foreground mb-3">
					<span>Selected: <strong class="text-foreground">{checkedCount} of {suggestions.length}</strong></span>
					{#if checkedCount > 0}<span class="font-medium text-foreground">Ready to generate</span>{/if}
				</div>
				<button
					class="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl font-semibold text-sm transition-opacity disabled:opacity-40 bg-primary text-primary-foreground"
					disabled={checkedCount === 0}
					onclick={generate}
				>
					<span class="text-primary-foreground/90">✦</span>
					Generate Improvements
				</button>
			</div>
		</div>
	</div>
</div>

<!-- ═══════════════════════════════════════════════════════════════════════ -->
<!-- STEP 3 — LOADING                                                       -->
<!-- ═══════════════════════════════════════════════════════════════════════ -->
{:else if step === 'loading'}
<div class="min-h-screen flex flex-col items-center justify-center px-4 py-12 gap-6">
	<!-- Room image with scan line -->
	<div class="relative w-full max-w-lg rounded-3xl overflow-hidden shadow-xl border-2 border-primary/30">
		<!-- Corner accents -->
		<div class="absolute top-3 left-3 w-6 h-6 pointer-events-none z-10">
			<div class="w-full h-0.5 rounded bg-foreground/60"></div>
			<div class="w-0.5 h-full rounded bg-foreground/60"></div>
		</div>
		<div class="absolute top-3 right-3 w-6 h-6 pointer-events-none z-10 flex flex-col items-end">
			<div class="w-full h-0.5 rounded bg-foreground/60"></div>
			<div class="w-0.5 h-full rounded bg-foreground/60"></div>
		</div>
		<div class="absolute bottom-3 left-3 w-6 h-6 pointer-events-none z-10 flex flex-col justify-end">
			<div class="w-0.5 h-full rounded bg-foreground/60"></div>
			<div class="w-full h-0.5 rounded bg-foreground/60"></div>
		</div>
		<div class="absolute bottom-3 right-3 w-6 h-6 pointer-events-none z-10 flex flex-col items-end justify-end">
			<div class="w-0.5 h-full rounded bg-foreground/60"></div>
			<div class="w-full h-0.5 rounded bg-foreground/60"></div>
		</div>

		{#if roomPreviewUrl}
			<img src={roomPreviewUrl} alt="Room" class="w-full object-cover max-h-72" />
		{/if}

		<!-- Scan line -->
		<div class="scan-line absolute left-0 right-0 h-0.5 pointer-events-none bg-foreground/70"></div>

		<!-- Centre icon -->
		<div class="absolute inset-0 flex items-center justify-center">
			<div class="w-16 h-16 rounded-full bg-white/90 shadow-lg flex items-center justify-center">
				<span class="text-2xl">{stepIcons[loadingIndex] ?? '✦'}</span>
			</div>
		</div>
	</div>

	<!-- Progress card -->
	<div class="w-full max-w-lg bg-card rounded-3xl shadow p-6 flex flex-col gap-5">
		<div class="text-center">
			<h2 class="text-xl font-serif font-semibold text-foreground">Applying your improvements...</h2>
			{#if checkedSuggestions[loadingIndex]}
				<p class="text-muted-foreground text-sm mt-2 italic line-clamp-2">"{checkedSuggestions[loadingIndex].text}"</p>
			{/if}
		</div>

		<!-- Progress bar -->
		<div class="h-2 rounded-full bg-muted overflow-hidden">
			<div class="h-full rounded-full transition-all duration-100 bg-primary" style="width: {loadingProgress}%;"></div>
		</div>

		<!-- Step dots -->
		<div class="flex justify-center gap-3">
			{#each checkedSuggestions.slice(0, 5) as _, i}
				<button
					class="w-9 h-9 rounded-full flex items-center justify-center text-sm transition-all {i === loadingIndex ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}"
				>
					{stepIcons[i]}
				</button>
			{/each}
		</div>

		<!-- Changes list -->
		<div class="bg-muted/50 rounded-xl p-4 space-y-1.5 text-sm">
			<p class="text-muted-foreground text-xs mb-2">Changes being applied:</p>
			{#each checkedSuggestions.slice(0, 6) as s, i}
				<div
					class="flex items-start gap-2 {i === loadingIndex ? 'text-foreground font-medium' : 'text-muted-foreground'}"
				>
					<span class="shrink-0 text-xs mt-0.5">{i + 1}</span>
					<span class="truncate text-xs">{s.text}</span>
				</div>
			{/each}
		</div>
	</div>

	<p class="text-sm text-muted-foreground">This may take a moment... creating something beautiful ✨</p>
</div>

<!-- ═══════════════════════════════════════════════════════════════════════ -->
<!-- STEP 4 — OUTPUT                                                        -->
<!-- ═══════════════════════════════════════════════════════════════════════ -->
{:else if step === 'output'}
<div class="min-h-screen flex flex-col">
	<!-- Header -->
	<header class="flex items-center justify-between px-6 py-4 bg-card border-b border-border">
		<div class="flex items-center gap-3">
			<div class="w-9 h-9 rounded-full flex items-center justify-center bg-primary text-primary-foreground">
				<span class="text-sm">✦</span>
			</div>
			<div>
				<h1 class="font-semibold text-foreground text-sm">Your Redesigned Space</h1>
				<p class="text-xs text-muted-foreground">Drag to compare before &amp; after</p>
			</div>
		</div>
		<div class="flex items-center gap-2">
			<Button
				variant="outline"
				class="text-sm gap-1.5 rounded-full"
				disabled={!generatedImageUrl || downloadBusy}
				onclick={downloadGenerated}
			>
				<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
				{downloadBusy ? 'Saving…' : 'Download'}
			</Button>
			<Button variant="outline" class="text-sm gap-1.5 rounded-full" onclick={startOver}>
				<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
				Redo
			</Button>
		</div>
	</header>

	<div class="flex-1 px-6 py-6 space-y-6 max-w-5xl mx-auto w-full">
		<!-- Before / After slider -->
		<div class="bg-card rounded-2xl shadow overflow-hidden">
			<div
				bind:this={sliderContainer}
				class="relative select-none overflow-hidden cursor-ew-resize"
				style="aspect-ratio: 16/9;"
				role="application"
				aria-label="Before and after room comparison. Drag or use plus and minus keys."
				onpointermove={onSliderPointerMove}
				onpointerup={onSliderPointerUp}
			>
				<!-- After: generated image (or original as fallback) -->
				{#if generatedImageUrl}
					<img src={generatedImageUrl} alt="After" class="absolute inset-0 w-full h-full object-cover" />
				{:else if roomPreviewUrl}
					<img src={roomPreviewUrl} alt="After" class="absolute inset-0 w-full h-full object-cover" />
				{/if}
				<!-- Before: original image clipped to left of slider -->
				{#if roomPreviewUrl}
					<img
						src={roomPreviewUrl}
						alt="Before"
						class="absolute inset-0 w-full h-full object-cover"
						style="clip-path: inset(0 {100 - sliderPct}% 0 0);"
					/>
				{/if}

				<!-- Divider line -->
				<div class="absolute top-0 bottom-0 w-0.5 bg-white shadow-lg pointer-events-none" style="left: {sliderPct}%"></div>

				<!-- Handle -->
				<div
					class="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-10 h-10 rounded-full bg-white shadow-xl flex items-center justify-center cursor-ew-resize z-10"
					style="left: {sliderPct}%"
					onpointerdown={onSliderPointerDown}
					role="slider"
					aria-valuenow={sliderPct}
					aria-valuemin={0}
					aria-valuemax={100}
					tabindex="0"
				>
					<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="15 18 9 12 15 6"/><polyline points="9 18 3 12 9 6" style="transform: translateX(12px)"/></svg>
				</div>

				<!-- Drag hint -->
				<div class="absolute bottom-3 left-1/2 -translate-x-1/2 bg-black/50 text-white text-xs rounded-full px-3 py-1 flex items-center gap-1 pointer-events-none">
					<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
					Drag to compare
					<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
				</div>
			</div>

			<div class="flex items-center justify-between px-4 py-3 border-t border-border">
				<button
					onclick={toggleAutoReveal}
					class="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
				>
					{#if autoReveal}
						<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
					{:else}
						<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
					{/if}
					Auto Reveal
				</button>
				<span class="text-xs text-muted-foreground">Use <kbd class="border border-border rounded px-1 text-xs">+</kbd> <kbd class="border border-border rounded px-1 text-xs">-</kbd> keys</span>
			</div>
		</div>

		<!-- Applied changes -->
		<div class="bg-card rounded-2xl shadow p-6">
			<div class="flex items-center gap-2 mb-4">
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
				<h2 class="font-semibold text-foreground">Applied Changes</h2>
				<span class="text-xs px-2 py-0.5 rounded-full font-medium bg-muted text-foreground border border-border">{checkedSuggestions.length} improvements</span>
			</div>
			<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
				{#each checkedSuggestions as s}
					<div class="flex items-start gap-2 bg-muted/50 rounded-xl p-3">
						<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" class="mt-0.5 shrink-0 text-muted-foreground"><polyline points="20 6 9 17 4 12"/></svg>
						<p class="text-xs text-muted-foreground leading-snug">{s.text}</p>
					</div>
				{/each}
			</div>
		</div>

		<!-- Product recommendations -->
		{#if products.length > 0}
		<div class="bg-card rounded-2xl shadow p-6">
			<h2 class="font-semibold text-foreground mb-1">Shop the Look</h2>
			<p class="text-xs text-muted-foreground mb-4">Specific products to bring your redesign to life</p>
			<div class="grid grid-cols-2 sm:grid-cols-3 gap-4">
				{#each products as p}
					<div class="border border-border rounded-xl overflow-hidden hover:shadow-md transition-shadow cursor-pointer group">
						<div class="h-24 flex items-center justify-center text-4xl bg-muted border-b border-border">
							{p.emoji}
						</div>
						<div class="p-3 space-y-1">
							<p class="text-sm font-medium text-foreground leading-tight">{p.name}</p>
							<p class="text-xs text-muted-foreground leading-snug">{p.reason}</p>
							<div class="flex items-center justify-between pt-1">
								<span class="text-xs text-muted-foreground">{p.store}</span>
								<span class="text-sm font-semibold text-foreground">{p.priceRange}</span>
							</div>
						</div>
					</div>
				{/each}
			</div>
		</div>
		{/if}
	</div>
</div>
{/if}

<style>
	.scan-line {
		animation: scan 2s ease-in-out infinite alternate;
		top: 0;
	}
	@keyframes scan {
		from { top: 5%; }
		to   { top: 90%; }
	}
</style>

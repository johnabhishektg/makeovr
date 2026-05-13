import { error, isHttpError, json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import OpenAI from 'openai'
import { OPENAI_API_KEY } from '$env/static/private'

export interface Product {
	name: string
	category: string
	emoji: string
	priceRange: string
	store: string
	reason: string
}

export const POST: RequestHandler = async ({ request }) => {
	if (!OPENAI_API_KEY?.trim()) {
		throw error(500, 'OPENAI_API_KEY is not set')
	}

	const openai = new OpenAI({ apiKey: OPENAI_API_KEY })

	try {
		const form = await request.formData()
		const imageFile = form.get('image')
		const suggestionsRaw = form.get('suggestions')

		let suggestions: string[] = []
		try {
			suggestions = JSON.parse(typeof suggestionsRaw === 'string' ? suggestionsRaw : '[]')
			if (!Array.isArray(suggestions)) suggestions = []
		} catch {
			throw error(400, 'Invalid suggestions JSON')
		}

		const suggestionLines = suggestions.map((s) => String(s).trim()).filter(Boolean)
		const hasRoomPhoto = imageFile instanceof File && imageFile.size > 0

		// ── Step 1: gpt-5.5 writes a targeted edit prompt ────────────────────────
		// Key: describe only what to CHANGE, not the full room. Structure preserved by images.edit().
		let editPrompt = suggestionLines.join('. ')
		try {
			const chat = await openai.chat.completions.create({
				model: 'gpt-5.5',
				messages: [
					{
						role: 'system',
						content: `You are an expert interior design image editor.
Write a concise image-editing instruction (under 150 words) for the changes to apply.
CRITICAL RULES:
- Describe ONLY what to change, not the full room.
- The room's dimensions, floor plan, camera angle, perspective, wall positions, and window locations must remain EXACTLY the same.
- Do not describe or change any element that is not in the requested improvements.
- Keep it photorealistic — changes should look like they were physically applied to the original photo.
- Output only the instruction text, no preamble.`
					},
					{
						role: 'user',
						content: hasRoomPhoto
							? [
									{
										type: 'image_url' as const,
										image_url: {
											url: `data:${(imageFile as File).type || 'image/jpeg'};base64,${Buffer.from(await (imageFile as File).arrayBuffer()).toString('base64')}`,
											detail: 'low' as const
										}
									},
									{
										type: 'text' as const,
										text: `Apply these specific improvements to the room: ${suggestionLines.join('; ')}. Preserve everything else exactly.`
									}
								]
							: `Apply these improvements to the room: ${suggestionLines.join('; ')}. Preserve the room structure and dimensions exactly.`
					}
				],
				max_completion_tokens: 250
			})
			editPrompt = chat.choices[0]?.message?.content?.trim() || editPrompt
		} catch (chatErr) {
			console.error('[api/generate] gpt-5.5 prompt step failed:', chatErr)
			// Fall through with raw suggestions
		}

		// ── Step 2: gpt-image-2 edits the original photo (image-to-image) ─────────
		// images.edit() takes the original room image and applies targeted changes,
		// preserving the room's dimensions, layout, and perspective.
		let imageUrl: string | null = null

		if (hasRoomPhoto) {
			const imgFile = imageFile as File
			const bytes = await imgFile.arrayBuffer()
			const imageBlob = new File([bytes], imgFile.name || 'room.png', {
				type: imgFile.type || 'image/png'
			})

			try {
				const editResponse = await openai.images.edit({
					model: 'gpt-image-2',
					image: imageBlob,
					prompt: editPrompt,
					n: 1,
					size: '1024x1024'
				})
				const imgData = (editResponse.data ?? [])[0]
				imageUrl =
					imgData?.url ??
					(imgData?.b64_json ? `data:image/png;base64,${imgData.b64_json}` : null)
			} catch (editErr) {
				console.error('[api/generate] images.edit failed, falling back to generate:', editErr)
				// Fallback: text-to-image if edit fails
				const genResponse = await openai.images.generate({
					model: 'gpt-image-2',
					prompt: editPrompt,
					n: 1,
					size: '1024x1024'
				})
				const imgData = (genResponse.data ?? [])[0]
				imageUrl =
					imgData?.url ??
					(imgData?.b64_json ? `data:image/png;base64,${imgData.b64_json}` : null)
			}
		} else {
			const genResponse = await openai.images.generate({
				model: 'gpt-image-2',
				prompt: editPrompt,
				n: 1,
				size: '1024x1024'
			})
			const imgData = (genResponse.data ?? [])[0]
			imageUrl =
				imgData?.url ??
				(imgData?.b64_json ? `data:image/png;base64,${imgData.b64_json}` : null)
		}

		if (!imageUrl) throw error(500, 'OpenAI returned no image')

		// ── Step 3: gpt-5.5 generates specific product recommendations ────────────
		let products: Product[] = []
		try {
			const productsChat = await openai.chat.completions.create({
				model: 'gpt-5.5',
				messages: [
					{
						role: 'system',
						content: `You are an interior design shopping assistant. Given a list of room improvements, return a JSON array of specific purchasable products.
Return ONLY a raw JSON array, no markdown, no explanation.
Each item: { "name": string, "category": string, "emoji": string, "priceRange": string, "store": string, "reason": string }
- name: specific product name (e.g. "West Elm Sculptural Arc Lamp")
- category: e.g. "Lighting", "Seating", "Tables", "Decor", "Art", "Plants"
- emoji: single relevant emoji
- priceRange: e.g. "$150–250"
- store: real retailer (IKEA, West Elm, CB2, Article, Wayfair, Target, etc.)
- reason: one short sentence on why it fits this improvement
Return 2 products per improvement, max 8 total.`
					},
					{
						role: 'user',
						content: `Room improvements applied: ${suggestionLines.join('; ')}`
					}
				],
				max_completion_tokens: 800
			})
			const raw = productsChat.choices[0]?.message?.content?.trim() ?? '[]'
			// Strip potential markdown fences
			const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim()
			products = JSON.parse(cleaned)
			if (!Array.isArray(products)) products = []
		} catch (prodErr) {
			console.error('[api/generate] product recommendations failed:', prodErr)
			products = []
		}

		return json({ imageUrl, prompt: editPrompt, products })
	} catch (e) {
		if (isHttpError(e)) throw e
		console.error('[api/generate] unexpected:', e)
		throw error(500, e instanceof Error ? e.message : 'Internal error')
	}
}

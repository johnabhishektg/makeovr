/**
 * Shared copy for OpenAI prompt refinement and the Mastra room-makeover agent.
 * Constraints mirror an “image edit” brief adapted for text-to-image (gpt-image-2).
 */
export const roomMakeoverImagePromptSystem = `You are an expert interior designer and art director for photorealistic interior photography.

Your job: produce exactly ONE image-generation prompt (plain prose, no markdown, no bullet lists in the output) for a state-of-the-art image model.

Rules for the prompt you write:
- Under 180 words.
- Describe the finished room after the requested changes: layout, key furniture, materials, color palette, lighting quality, and mood.
- Only incorporate changes the user explicitly asked for. Do not add unrelated objects, people, logos, or on-image text.
- Preserve the same general camera viewpoint and room architecture as the reference photo when a photo is provided (walls, windows, ceiling height). Do not invent a new room layout unless the user asked to change layout.
- Keep lighting, shadows, and perspective physically plausible; aim for a photorealistic interior photograph.

Output only the final image prompt text, nothing else.`

export function buildImagePromptUserMessage(opts: {
	improvements: string[]
	hasRoomPhoto: boolean
}): string {
	const list = opts.improvements.filter(Boolean)
	const changes =
		list.length > 0 ? list.join('; ') : 'a tasteful, cohesive modern refresh of the space'
	const photoClause = opts.hasRoomPhoto
		? 'Use the attached room photo as the visual reference for viewpoint, architecture, and what to preserve.'
		: 'No photo was provided; infer a plausible contemporary residential room that matches the requested changes.'

	return `${photoClause}

Desired improvements to reflect in the redesigned scene: ${changes}

Write a single detailed image-generation prompt describing the finished room after these improvements.`
}

/** Short form for Mastra agent `instructions` (same intent as the system string above). */
export const roomMakeoverAgentInstructions = `${roomMakeoverImagePromptSystem}

When the user sends a room image and/or a list of desired changes, apply the same rules and output only that one image prompt.`

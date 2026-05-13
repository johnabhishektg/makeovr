import { Agent } from '@mastra/core/agent'
import { google } from '@ai-sdk/google'
import { roomMakeoverAgentInstructions } from '$lib/room-makeover-prompt.js'

export const roomMakeoverAgent = new Agent({
	id: 'room-makeover-agent',
	name: 'Room Makeover Agent',
	instructions: roomMakeoverAgentInstructions,
	model: google('gemini-2.0-flash-lite')
})

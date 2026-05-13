import { mastra } from '../mastra/index.js'

export { mastra }

/** Back-compat helper used by legacy routes. */
export function getMastra() {
	return mastra
}

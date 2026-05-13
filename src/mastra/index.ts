import fs from 'node:fs'
import path from 'node:path'
import { Mastra } from '@mastra/core'
import { LibSQLStore } from '@mastra/libsql'
import { roomMakeoverAgent } from './agents/room-makeover-agent.js'

const mastraDir = path.join(process.cwd(), '.mastra')
fs.mkdirSync(mastraDir, { recursive: true })

const dbFile = path.join(mastraDir, 'mastra.db')

export const mastra = new Mastra({
	storage: new LibSQLStore({
		id: 'mastra-store',
		url: `file:${dbFile}`
	}),
	agents: {
		'room-makeover-agent': roomMakeoverAgent
	}
})

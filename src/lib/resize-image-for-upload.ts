const MAX_EDGE = 2048
const JPEG_QUALITY = 0.85

function outputName(originalName: string, mime: string): string {
	const base = originalName.replace(/\.[^/.]+$/, '') || 'room'
	if (mime === 'image/jpeg') return `${base}.jpg`
	if (mime === 'image/png') return `${base}.png`
	return `${base}.jpg`
}

/**
 * Downscale large photos before upload to reduce payload and model latency.
 * JPEG/WebP re-encode as JPEG; PNG stays PNG (alpha preserved on resize draw).
 */
export async function resizeImageForUpload(file: File): Promise<File> {
	if (!file.type.startsWith('image/')) return file

	let bitmap: ImageBitmap
	try {
		bitmap = await createImageBitmap(file)
	} catch {
		return file
	}

	const { width: w, height: h } = bitmap
	const maxDim = Math.max(w, h)
	if (maxDim <= MAX_EDGE) {
		bitmap.close()
		return file
	}

	const scale = MAX_EDGE / maxDim
	const nw = Math.max(1, Math.round(w * scale))
	const nh = Math.max(1, Math.round(h * scale))

	const canvas = document.createElement('canvas')
	canvas.width = nw
	canvas.height = nh
	const ctx = canvas.getContext('2d')
	if (!ctx) {
		bitmap.close()
		return file
	}
	ctx.drawImage(bitmap, 0, 0, nw, nh)
	bitmap.close()

	const usePng = file.type === 'image/png'
	const mimeOut = usePng ? 'image/png' : 'image/jpeg'

	const blob = await new Promise<Blob | null>((resolve) => {
		if (usePng) {
			canvas.toBlob((b) => resolve(b), 'image/png')
		} else {
			canvas.toBlob((b) => resolve(b), 'image/jpeg', JPEG_QUALITY)
		}
	})

	if (!blob) return file

	return new File([blob], outputName(file.name, mimeOut), { type: mimeOut })
}

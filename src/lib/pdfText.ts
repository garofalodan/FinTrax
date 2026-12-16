import type { TextItem } from './mckennaReport'

/**
 * Pulls the positioned text out of every page of a PDF. pdf.js is loaded only when needed, so the
 * rest of the app stays small.
 */
export async function pdfTextItems(bytes: Uint8Array): Promise<TextItem[][]> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: bytes })
  const doc = await task.promise
  const pages: TextItem[][] = []
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n)
    const height = page.getViewport({ scale: 1 }).height
    const content = await page.getTextContent()
    const items: TextItem[] = []
    for (const item of content.items) {
      if (!('str' in item)) continue
      items.push({ str: item.str, x: item.transform[4], y: height - item.transform[5], width: item.width })
    }
    pages.push(items)
  }
  await task.destroy()
  return pages
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

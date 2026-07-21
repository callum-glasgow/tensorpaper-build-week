import { promises as fs } from 'node:fs'
import path from 'node:path'
import { type Session } from 'electron'

import { APP_DEEP_LINK_SCHEME } from '../src/shared/appLinks.js'

const SCHEME = APP_DEEP_LINK_SCHEME

type ProtocolContext = {
  rendererDistPath: string
  session: Session
}

const guessStaticContentType = (filePath: string) => {
  if (filePath.endsWith('.html')) return 'text/html; charset=utf-8'
  if (filePath.endsWith('.js')) return 'text/javascript; charset=utf-8'
  if (filePath.endsWith('.mjs')) return 'text/javascript; charset=utf-8'
  if (filePath.endsWith('.css')) return 'text/css; charset=utf-8'
  if (filePath.endsWith('.svg')) return 'image/svg+xml'
  if (filePath.endsWith('.json')) return 'application/json; charset=utf-8'
  if (filePath.endsWith('.png')) return 'image/png'
  if (filePath.endsWith('.jpg') || filePath.endsWith('.jpeg')) return 'image/jpeg'
  if (filePath.endsWith('.woff2')) return 'font/woff2'
  if (filePath.endsWith('.ico')) return 'image/x-icon'
  return 'application/octet-stream'
}

const readStaticFile = async (filePath: string) => {
  const data = await fs.readFile(filePath)
  return new Response(data, {
    headers: {
      'content-type': guessStaticContentType(filePath),
    },
  })
}

const resolveStaticFilePath = (rendererDistPath: string, pathname: string) => {
  const normalizedPath = pathname === '/' ? '/index.html' : pathname
  const relativePath = normalizedPath.replace(/^\/+/, '')
  const candidatePath = path.join(rendererDistPath, relativePath)
  return candidatePath
}

export const registerTensorpaperProtocol = async (context: ProtocolContext) => {
  await context.session.protocol.handle(SCHEME, async (request) => {
    const url = new URL(request.url)
    const pathname = decodeURIComponent(url.pathname)

    const staticFilePath = resolveStaticFilePath(context.rendererDistPath, pathname)
    try {
      const stat = await fs.stat(staticFilePath)
      if (stat.isFile()) {
        return readStaticFile(staticFilePath)
      }
    } catch {
      if (/\.[a-z0-9]+$/i.test(pathname)) return new Response('Not found', { status: 404 })
    }

    return readStaticFile(path.join(context.rendererDistPath, 'index.html'))
  })
}
